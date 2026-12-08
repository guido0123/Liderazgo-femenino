const { createHmac, timingSafeEqual } = require('node:crypto');

const COOKIE = '__Host-autoliderazgo';
const SESSION_SECONDS = 12 * 60 * 60;
const HEADERS = { 'Cache-Control': 'private, no-store' };

function json(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', ...headers },
    body: JSON.stringify(body),
  };
}

function normalizarCorreo(value) {
  if (typeof value !== 'string') return '';
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) ? email : '';
}

function firma(payload) {
  return createHmac('sha256', process.env.ACCESS_SESSION_SECRET).update(payload).digest();
}

function cookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

function crearSesion(email) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = Buffer.from(JSON.stringify({ email, exp })).toString('base64url');
  return cookie(`${payload}.${firma(payload).toString('base64url')}`, SESSION_SECONDS);
}

function eliminarSesion() {
  return cookie('', 0);
}

function correoDeSesion(event) {
  const token = (event.headers?.cookie || event.headers?.Cookie || '')
    .split(';').map(part => part.trim()).find(part => part.startsWith(COOKIE + '='))
    ?.slice(COOKIE.length + 1);
  if (!token || !/^[\w-]{1,1024}\.[\w-]{43}$/.test(token)) return '';
  const [payload, signature] = token.split('.');
  try {
    const bytes = Buffer.from(signature, 'base64url');
    const expected = firma(payload);
    if (bytes.length !== expected.length || !timingSafeEqual(bytes, expected)) return '';
    const { email, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Number.isInteger(exp) && exp > Date.now() / 1000 ? normalizarCorreo(email) : '';
  } catch {
    return '';
  }
}

async function consultarMake(email) {
  if (!process.env.MAKE_ACCESS_WEBHOOK_URL || !process.env.ACCESS_SESSION_SECRET) return 503;
  try {
    const url = new URL(process.env.MAKE_ACCESS_WEBHOOK_URL);
    if (url.protocol !== 'https:') return 503;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email }),
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return 503;
    const rawText = await response.text();
    const result = JSON.parse(rawText);
    const allowed = result?.allowed === true || result?.allowed === 'true';
    if (allowed) return 200;
    if (result?.allowed === false || result?.allowed === 'false') return 403;
  } catch {
    // Los detalles del webhook y los correos permanecen en el servidor.
  }
  return 503;
}

async function validarSesion(event) {
  if (!process.env.ACCESS_SESSION_SECRET) return { status: 503 };
  const email = correoDeSesion(event);
  if (!email) return { status: 401 };
  return { email, status: await consultarMake(email) };
}

module.exports = { HEADERS, json, normalizarCorreo, crearSesion, eliminarSesion, consultarMake, validarSesion };