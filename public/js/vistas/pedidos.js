// Confirmación y seguimiento de pedidos del comprador (RF-04).
import { h, soles, fecha, nuevoId } from '../dom.js';
import { api } from '../api.js';
import { titulo, vacio } from '../comun.js';

export function tablaDetalles(orden, idCaption) {
  return h('div', { class: 'tabla-envoltura' },
    h('table', {},
      h('caption', { id: idCaption, class: 'solo-lectores' }, `Productos del pedido ${orden.codigoOrden}`),
      h('thead', {}, h('tr', {},
        h('th', { scope: 'col' }, 'Producto'),
        h('th', { scope: 'col', class: 'num' }, 'Cantidad'),
        h('th', { scope: 'col', class: 'num' }, 'Precio unitario'),
        h('th', { scope: 'col', class: 'num' }, 'Subtotal'),
      )),
      h('tbody', {}, orden.detalles.map((d) => h('tr', { 'data-testid': 'detalle-orden' },
        h('th', { scope: 'row' }, d.nombre, d.tipoPrecio === 'MAYORISTA' ? [' ', h('span', { class: 'etiqueta-mayorista' }, 'Mayorista')] : null),
        h('td', { class: 'num' }, d.cantidad),
        h('td', { class: 'num', 'data-testid': 'precio-historico' }, soles(d.precioUnitarioHistorico)),
        h('td', { class: 'num' }, soles(d.subtotalLinea)),
      ))),
    ),
  );
}

function tarjetaOrden(o, { encabezado = 'h2' } = {}) {
  const idTitulo = nuevoId('orden');
  return h('article', { class: 'tarjeta orden', 'aria-labelledby': idTitulo, 'data-testid': 'orden' },
    h('div', { class: 'orden__cabecera' },
      h(encabezado, { id: idTitulo }, 'Pedido ', h('span', { class: 'codigo', 'data-testid': 'codigo-orden' }, o.codigoOrden)),
      h('span', { class: 'etiqueta-estado', 'data-estado': o.estadoOrden, 'data-testid': 'estado-orden' }, o.estadoOrden),
    ),
    h('p', { class: 'orden__meta' }, `${fecha(o.fechaOrden)} · ${o.productor.nombreEmprendimiento} (${o.productor.region}) · Pedido ${o.tipoOrden.toLowerCase()}`),
    tablaDetalles(o, nuevoId('cap')),
    h('dl', { class: 'resumen-orden' },
      h('dt', {}, 'Subtotal'), h('dd', {}, soles(o.subtotal)),
      h('dt', {}, 'Envío'), h('dd', {}, soles(o.montoEnvio)),
      h('dt', { class: 'total' }, 'Total'), h('dd', { class: 'total', 'data-testid': 'total-orden' }, soles(o.montoTotal)),
      h('dt', {}, 'El artesano recibe'), h('dd', {}, `${soles(o.montoLiquidacionProductor)} (${100 - o.porcentajeComision} %)`),
    ),
    h('p', { class: 'orden__meta' }, `Entrega en ${o.direccionEntrega}, ${o.ciudadEntrega}. Contacto: ${o.telefonoContacto}.`),
  );
}

export async function vistaOrden({ coincidencias: [codigo] }) {
  let codigos = [codigo];
  try {
    const ultimas = JSON.parse(sessionStorage.getItem('aynimarket.ultimas') || '[]');
    if (ultimas.includes(codigo)) codigos = ultimas;
  } catch { /* sin almacenamiento */ }
  const ordenes = await Promise.all(codigos.map((c) => api(`/ordenes/${encodeURIComponent(c)}`)));

  return h('div', {},
    h('section', { class: 'tarjeta confirmacion', 'aria-labelledby': 'titulo-confirmacion' },
      h('div', { class: 'confirmacion__icono', 'aria-hidden': 'true' }, '✓'),
      titulo('¡Gracias por tu compra!', { id: 'titulo-confirmacion' }),
      h('p', {}, ordenes.length > 1
        ? `Generamos ${ordenes.length} pedidos, uno por cada artesano. Cada uno prepara y despacha su parte.`
        : 'Tu pedido fue registrado. El artesano lo confirmará pronto.'),
    ),
    h('h2', { class: 'solo-lectores' }, 'Detalle de pedidos'),
    ordenes.map((o) => tarjetaOrden(o, { encabezado: 'h3' })),
    h('p', {}, h('a', { class: 'boton boton--secundario', href: '#/pedidos' }, 'Ver todos mis pedidos'), ' ',
      h('a', { class: 'boton', href: '#/' }, 'Seguir comprando')),
  );
}

export async function vistaPedidos() {
  const ordenes = await api('/ordenes');
  return h('div', {},
    titulo('Mis pedidos'),
    ordenes.length ? ordenes.map((o) => tarjetaOrden(o)) : vacio('Aún no has hecho pedidos.', h('a', { class: 'boton', href: '#/' }, 'Ir al catálogo')),
  );
}
