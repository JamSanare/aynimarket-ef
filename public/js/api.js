// Cliente de la API REST con manejo de sesión (JWT).
const CLAVE = 'aynimarket.sesion';

export const sesion = {
  obtener() {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || null; } catch { return null; }
  },
  guardar(datos) {
    try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch { /* modo privado */ }
  },
  cerrar() {
    try { localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento */ }
  },
  get usuario() { return this.obtener()?.usuario || null; },
  get rol() { return this.usuario?.rol || null; },
};

export class ErrorApi extends Error {
  constructor(status, error) {
    super(error?.mensaje || 'Error de comunicación con el servidor');
    this.status = status;
    this.codigo = error?.codigo;
    this.detalles = error?.detalles;
    this.mensaje = this.message;
  }
}

export async function api(ruta, { metodo = 'GET', cuerpo, formulario } = {}) {
  const headers = {};
  const s = sesion.obtener();
  if (s?.token) headers.Authorization = `Bearer ${s.token}`;
  let body;
  if (formulario) body = formulario;
  else if (cuerpo !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(cuerpo); }

  let res;
  try {
    res = await fetch(`/api${ruta}`, { method: metodo, headers, body });
  } catch {
    throw new ErrorApi(0, { mensaje: 'No hay conexión con el servidor. Verifique su internet.' });
  }
  const datos = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401 && s?.token) {
    sesion.cerrar();
    window.dispatchEvent(new Event('sesion-expirada'));
  }
  if (!res.ok) throw new ErrorApi(res.status, datos?.error);
  return datos;
}
