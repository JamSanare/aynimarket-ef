// AyniMarket – enrutador del frontend (SPA accesible con hash routing).
import { h } from './dom.js';
import { api, sesion } from './api.js';
import { mensajeError } from './comun.js';
import { vistaCatalogo } from './vistas/catalogo.js';
import { vistaCarrito, vistaCheckout } from './vistas/carrito.js';
import { vistaIngresar, vistaRegistro } from './vistas/cuenta.js';
import { vistaPedidos, vistaOrden } from './vistas/pedidos.js';
import { vistaPanel, vistaFormularioProducto } from './vistas/panel.js';
import { vistaAuditoria } from './vistas/auditoria.js';

const RUTAS = [
  { patron: /^\/$/, vista: vistaCatalogo, titulo: 'Catálogo' },
  { patron: /^\/carrito$/, vista: vistaCarrito, titulo: 'Carrito', rol: 'COMPRADOR' },
  { patron: /^\/checkout$/, vista: vistaCheckout, titulo: 'Confirmar compra', rol: 'COMPRADOR' },
  { patron: /^\/pedidos$/, vista: vistaPedidos, titulo: 'Mis pedidos', rol: 'COMPRADOR' },
  { patron: /^\/orden\/([\w-]+)$/, vista: vistaOrden, titulo: 'Pedido confirmado', rol: 'COMPRADOR' },
  { patron: /^\/ingresar$/, vista: vistaIngresar, titulo: 'Ingresar' },
  { patron: /^\/registro$/, vista: vistaRegistro, titulo: 'Crear cuenta' },
  { patron: /^\/panel(?:\/(ordenes|productos))?$/, vista: vistaPanel, titulo: 'Panel del artesano', rol: 'PRODUCTOR' },
  { patron: /^\/panel\/producto\/(nuevo|\d+)$/, vista: vistaFormularioProducto, titulo: 'Producto', rol: 'PRODUCTOR' },
  { patron: /^\/auditoria$/, vista: vistaAuditoria, titulo: 'Auditoría', rol: 'ADMIN' },
];

function leerHash() {
  const [ruta, consulta = ''] = (location.hash.slice(1) || '/').split('?');
  return { ruta: ruta || '/', params: new URLSearchParams(consulta) };
}

async function pintarNav() {
  const nav = document.getElementById('nav');
  const { ruta } = leerHash();
  const rol = sesion.rol;
  const enlace = (href, texto, extra) => {
    const actual = href === `#${ruta}` || (href !== '#/' && `#${ruta}`.startsWith(href));
    return h('li', {}, h('a', { href, 'aria-current': actual ? 'page' : null }, texto, extra || null));
  };

  const items = [enlace('#/', 'Catálogo')];
  if (rol === 'COMPRADOR') {
    let cantidad = 0;
    try { cantidad = (await api('/carrito')).totales.cantidadItems; } catch { /* sin carrito */ }
    items.push(enlace('#/carrito', 'Carrito',
      h('span', { class: 'contador', 'data-testid': 'contador-carrito', 'aria-label': `${cantidad} unidades` }, String(cantidad))));
    items.push(enlace('#/pedidos', 'Mis pedidos'));
  }
  if (rol === 'PRODUCTOR') items.push(enlace('#/panel', 'Mi panel'));
  if (rol === 'ADMIN') items.push(enlace('#/auditoria', 'Auditoría'));
  if (rol) {
    items.push(h('li', {}, h('button', {
      type: 'button',
      onClick: () => { sesion.cerrar(); location.hash = '#/'; },
    }, `Salir (${sesion.usuario.nombres.split(' ')[0]})`)));
  } else {
    items.push(enlace('#/ingresar', 'Ingresar'), enlace('#/registro', 'Crear cuenta'));
  }
  nav.replaceChildren(...items);
}

let navegacionActual = 0;

async function enrutar() {
  const id = ++navegacionActual;
  const { ruta, params } = leerHash();
  const main = document.getElementById('contenido');
  const def = RUTAS.find((r) => r.patron.test(ruta));

  pintarNav();

  if (!def) {
    main.replaceChildren(h('h1', { tabindex: '-1' }, 'Página no encontrada'), h('p', {}, h('a', { href: '#/' }, 'Volver al catálogo')));
    return enfocar(main, 'Página no encontrada');
  }
  if (def.rol && sesion.rol !== def.rol) {
    location.hash = sesion.rol ? '#/' : `#/ingresar?volver=${encodeURIComponent(ruta)}`;
    return undefined;
  }

  const coincidencias = ruta.match(def.patron).slice(1);
  try {
    const contenido = await def.vista({ params, coincidencias, refrescarNav: pintarNav });
    if (id !== navegacionActual) return undefined; // el usuario ya navegó a otra página
    main.replaceChildren(contenido);
  } catch (err) {
    if (id !== navegacionActual) return undefined;
    main.replaceChildren(h('h1', { tabindex: '-1' }, 'No pudimos cargar la página'), mensajeError(err));
  }
  return enfocar(main, def.titulo);
}

// WCAG 2.4.3 / 2.4.2: al cambiar de página se actualiza el título y el foco va al encabezado principal.
function enfocar(main, titulo) {
  const h1 = main.querySelector('h1');
  // En el catálogo la pestaña muestra solo "Catálogo"; en las demás páginas, el encabezado principal.
  const textoPestana = titulo === 'Catálogo' ? titulo : (h1?.textContent || titulo);
  document.title = `${textoPestana} – AyniMarket`;
  // Una vista puede pedir el foco en otro elemento (p. ej. los resultados tras filtrar).
  const objetivo = main.querySelector('[data-enfocar]') || h1 || main;
  if (document.body.dataset.cargado) objetivo.focus({ preventScroll: false });
  document.body.dataset.cargado = 'true';
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', enrutar);
window.addEventListener('sesion-expirada', () => { location.hash = '#/ingresar'; });
window.addEventListener('carrito-actualizado', pintarNav);
enrutar();
