const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { HEADERS, eliminarSesion, validarSesion } = require('../lib/acceso');

// Netlify puede empaquetar las funciones en rutas distintas según el bundler,
// así que se prueban varias ubicaciones para encontrar la carpeta workbook/.
function leer(nombre) {
  const bases = [
    process.env.LAMBDA_TASK_ROOT && join(process.env.LAMBDA_TASK_ROOT, 'workbook'),
    join(__dirname, 'workbook'),
    join(__dirname, '../workbook'),
    join(__dirname, '../../workbook'),
    join(process.cwd(), 'workbook'),
  ].filter(Boolean);
  for (const base of bases) {
    const ruta = join(base, nombre);
    if (existsSync(ruta)) return readFileSync(ruta, 'utf8');
  }
  throw new Error('No se encontró workbook/' + nombre);
}

const sinCierreScript = (texto) => texto.replace(/<\/script/gi, '<\\/script');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return { statusCode: 405, headers: { ...HEADERS, Allow: 'GET' }, body: '' };

  const { email, status } = await validarSesion(event);
  if (status !== 200) {
    const aviso = status === 403 ? 'sin-acceso' : status === 503 ? 'error' : 'sesion';
    const headers = { ...HEADERS, Location: '/?acceso=' + aviso };
    if (status === 403) headers['Set-Cookie'] = eliminarSesion();
    return { statusCode: 303, headers, body: '' };
  }

  let plantilla, casos, datos, app;
  try {
    plantilla = leer('index.html');
    casos = leer('casos.js');
    datos = leer('data.js');
    app = leer('app.js');
  } catch (e) {
    return { statusCode: 500, headers: { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }, body: 'No se pudo cargar el workbook.' };
  }

  const inlineEmail = JSON.stringify(email).replace(/</g, '\\u003c');
  return {
    statusCode: 200,
    headers: { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' },
    body: plantilla
      .replace('/* CORREO_DE_SESION */ null', () => inlineEmail)
      .replace('/* CASOS_DEL_WORKBOOK */', () => sinCierreScript(casos))
      .replace('/* DATOS_DEL_WORKBOOK */', () => sinCierreScript(datos))
      .replace('/* APP_DEL_WORKBOOK */', () => sinCierreScript(app)),
  };
};
