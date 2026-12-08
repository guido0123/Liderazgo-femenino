const {
  json, normalizarCorreo, crearSesion, eliminarSesion, consultarMake, validarSesion,
} = require('../lib/acceso');

exports.handler = async (event) => {
  if (event.httpMethod === 'GET') {
    const { status } = await validarSesion(event);
    return json(status, { allowed: status === 200 }, status === 403 ? { 'Set-Cookie': eliminarSesion() } : {});
  }
  if (event.httpMethod !== 'POST') return json(405, { allowed: false }, { Allow: 'GET, POST' });
  const contentType = event.headers?.['content-type'] || event.headers?.['Content-Type'] || '';
  if (contentType.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json(415, { allowed: false });
  }

  let body;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body;
    body = JSON.parse(raw);
  } catch {
    return json(400, { allowed: false });
  }
  if (body?.action === 'logout') return json(200, { allowed: false }, { 'Set-Cookie': eliminarSesion() });
  const email = normalizarCorreo(body?.email);
  if (!email) return json(400, { allowed: false });

  const status = await consultarMake(email);
  if (status === 200) return json(200, { allowed: true }, { 'Set-Cookie': crearSesion(email) });
  return json(status, { allowed: false }, { 'Set-Cookie': eliminarSesion() });
};
