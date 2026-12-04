// Bitácora inmutable de cambios de precio y stock (RNF-06), solo administradores.
import { h, fecha, campo, nuevoId } from '../dom.js';
import { api } from '../api.js';
import { irA, titulo, vacio } from '../comun.js';

export async function vistaAuditoria({ params }) {
  const idProducto = params.get('idProducto') || '';
  const [filas, catalogo] = await Promise.all([
    api(`/admin/auditoria${idProducto ? `?idProducto=${encodeURIComponent(idProducto)}` : ''}`),
    api('/productos?tamanoPagina=48'),
  ]);

  const form = h('form', { class: 'acciones-fila', role: 'search', 'aria-label': 'Filtrar auditoría' },
    campo({ etiqueta: 'Producto', nombre: 'idProducto', tipo: 'select', valor: idProducto,
      opciones: [['', 'Todos los productos'], ...catalogo.productos.map((p) => [p.idProducto, p.nombre])] }),
    h('button', { class: 'boton boton--secundario', type: 'submit' }, 'Filtrar'),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = form.elements.idProducto.value;
    irA(v ? `#/auditoria?idProducto=${v}` : '#/auditoria');
  });

  const idCaption = nuevoId('cap');
  return h('div', {},
    titulo('Auditoría de precios y stock'),
    h('p', {}, 'Registro inmutable de cada cambio: quién lo hizo, cuándo, el valor anterior y el nuevo. No se puede editar ni borrar.'),
    form,
    filas.length
      ? h('div', { class: 'tabla-envoltura' }, h('table', { 'aria-describedby': idCaption },
        h('caption', { id: idCaption }, `${filas.length} registros (más recientes primero)`),
        h('thead', {}, h('tr', {},
          ['Fecha', 'Producto', 'Campo', 'Anterior', 'Nuevo', 'Usuario', 'Motivo'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, filas.map((f) => h('tr', {},
          h('td', {}, fecha(f.fecha)),
          h('th', { scope: 'row' }, f.producto),
          h('td', {}, f.campo),
          h('td', { class: 'num' }, f.valorAnterior ?? '—'),
          h('td', { class: 'num' }, f.valorNuevo),
          h('td', {}, f.usuario),
          h('td', {}, f.motivo),
        ))),
      ))
      : vacio('No hay registros para este filtro.'),
  );
}
