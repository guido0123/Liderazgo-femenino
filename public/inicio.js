const form = document.getElementById('login');
const input = form.elements.email;
const button = form.querySelector('button');
const message = document.getElementById('login-message');
const ACCESS_URL = '/.netlify/functions/acceso';
const STORAGE_KEY = 'liderazgo_femenino_auth';
const DENIED = 'Este correo no tiene acceso vigente. Revisa que sea el mismo que usaste en Hotmart.';
const UNAVAILABLE = 'No pudimos verificar el acceso. Inténtalo de nuevo en unos momentos.';

try {
  input.value = localStorage.getItem(STORAGE_KEY) || '';
} catch {}

const notice = new URLSearchParams(location.search).get('acceso');
if (notice === 'sin-acceso') message.textContent = DENIED;
if (notice === 'error') message.textContent = UNAVAILABLE;
if (notice === 'sesion') message.textContent = 'Ingresa tu correo nuevamente para continuar.';

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  const email = input.value.trim().toLowerCase();
  button.disabled = true;
  input.readOnly = true;
  button.textContent = 'Verificando…';
  message.textContent = '';

  try {
    const res = await fetch(ACCESS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const result = await res.json();
    if (res.ok && result.allowed === true) {
      try {
        localStorage.setItem(STORAGE_KEY, email);
      } catch {}
      location.assign('/workbook' + location.hash);
      return;
    }
    message.textContent = res.status === 403 ? DENIED
      : res.status === 400 ? 'Escribe un correo válido.' : UNAVAILABLE;
  } catch {
    message.textContent = UNAVAILABLE;
  }
  button.disabled = false;
  input.readOnly = false;
  button.textContent = 'Entrar al workbook';
});
