// Panel del artesano: resumen, órdenes recibidas (RF-06) y productos (RF-05).
import { h, soles, fecha, avisar, anunciar, campo, mostrarErrores, limpiarErrores, nuevoId } from '../dom.js';
import { api, sesion } from '../api.js';
import { irA, titulo, vacio } from '../comun.js';
import { tablaDetalles } from './pedidos.js';

const MAX_IMAGEN = 2 * 1024 * 1024;

export async function vistaPanel({ coincidencias: [seccion = 'ordenes'] }) {
  const resumen = await api('/productor/resumen');
  const contenido = seccion === 'productos' ? await seccionProductos() : await seccionOrdenes();

  const pestana = (href, texto, activa) => h('a', { href, 'aria-current': activa ? 'page' : null }, texto);

  return h('div', {},
    titulo(`Hola, ${sesion.usuario.nombres.split(' ')[0]}`),
    h('p', {}, sesion.usuario.nombreEmprendimiento, ' · ', sesion.usuario.region),
    h('section', { 'aria-labelledby': 'titulo-indicadores' },
      h('h2', { id: 'titulo-indicadores', class: 'solo-lectores' }, 'Resumen de ventas'),
      h('ul', { class: 'indicadores' },
        indicador(resumen.totalOrdenes, 'Pedidos recibidos'),
        indicador(resumen.porEstado.Pendiente || 0, 'Pendientes de confirmar'),
        indicador(soles(resumen.ventasBrutas), 'Ventas brutas'),
        indicador(soles(resumen.liquidacionNeta), 'Lo que recibes (neto)'),
      ),
    ),
    h('nav', { class: 'pestanas', 'aria-label': 'Secciones del panel' },
      pestana('#/panel/ordenes', 'Pedidos recibidos', seccion === 'ordenes'),
      pestana('#/panel/productos', 'Mis productos', seccion === 'productos'),
    ),
    contenido,
  );
}

const indicador = (valor, nombre) => h('li', { class: 'indicador' }, h('span', { class: 'indicador__valor' }, valor), h('span', { class: 'indicador__nombre' }, nombre));

async function seccionOrdenes() {
  const ordenes = await api('/productor/ordenes');
  if (!ordenes.length) return vacio('Todavía no recibes pedidos. Asegúrate de tener productos publicados.');

  return h('section', { 'aria-labelledby': 'titulo-ordenes' },
    h('h2', { id: 'titulo-ordenes' }, 'Pedidos recibidos'),
    ordenes.map((o) => {
      const idTitulo = nuevoId('orden');
      const estado = h('span', { class: 'etiqueta-estado', 'data-estado': o.estadoOrden, 'data-testid': 'estado-orden' }, o.estadoOrden);
      const acciones = h('div', { class: 'acciones-fila' });

      const pintarAcciones = (siguientes) => {
        acciones.replaceChildren(...siguientes.map((sig) => h('button', {
          class: 'boton boton--chico', type: 'button', 'data-testid': 'avanzar-estado',
          onClick: async (e) => {
            e.currentTarget.disabled = true;
            try {
              const r = await api(`/productor/ordenes/${o.idOrden}/estado`, { metodo: 'PATCH', cuerpo: { estado: sig } });
              estado.textContent = r.estadoOrden;
              estado.dataset.estado = r.estadoOrden;
              pintarAcciones(r.siguientesEstados);
              anunciar(`Pedido ${o.codigoOrden} marcado como ${r.estadoOrden}`);
              (acciones.querySelector('button') || estado).focus?.();
            } catch (err) {
              avisar(err.mensaje, 'error');
              e.currentTarget.disabled = false;
            }
          },
        }, `Marcar como "${sig}"`)));
        if (!siguientes.length) acciones.append(h('span', {}, 'Pedido completado'));
      };
      pintarAcciones(o.siguientesEstados);

      return h('article', { class: 'tarjeta orden', 'aria-labelledby': idTitulo, 'data-testid': 'orden-recibida' },
        h('div', { class: 'orden__cabecera' },
          h('h3', { id: idTitulo }, 'Pedido ', h('span', { class: 'codigo' }, o.codigoOrden)),
          estado,
        ),
        h('p', { class: 'orden__meta' },
          `${fecha(o.fechaOrden)} · ${o.comprador.nombres} · ${o.direccionEntrega}, ${o.ciudadEntrega} · Cel. ${o.telefonoContacto}`),
        tablaDetalles(o, nuevoId('cap')),
        h('p', {}, `Pedido ${o.tipoOrden.toLowerCase()}: venta ${soles(o.subtotal)} − comisión ${o.porcentajeComision} % (${soles(o.montoComisionPlataforma)}) = `,
          h('strong', {}, `recibes ${soles(o.montoLiquidacionProductor)}`)),
        acciones,
      );
    }),
  );
}

async function seccionProductos() {
  const productos = await api('/productor/productos');
  return h('section', { 'aria-labelledby': 'titulo-productos' },
    h('div', { class: 'resultados__cabecera' },
      h('h2', { id: 'titulo-productos' }, 'Mis productos'),
      h('a', { class: 'boton', href: '#/panel/producto/nuevo', 'data-testid': 'nuevo-producto' }, '+ Publicar producto'),
    ),
    productos.length
      ? h('div', { class: 'tabla-envoltura' }, h('table', {},
        h('caption', {}, `${productos.length} productos publicados`),
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col' }, 'Producto'),
          h('th', { scope: 'col', class: 'num' }, 'Precio'),
          h('th', { scope: 'col', class: 'num' }, 'Mayorista'),
          h('th', { scope: 'col', class: 'num' }, 'Stock'),
          h('th', { scope: 'col' }, 'Estado'),
          h('th', { scope: 'col' }, h('span', { class: 'solo-lectores' }, 'Acciones')),
        )),
        h('tbody', {}, productos.map((p) => h('tr', {},
          h('th', { scope: 'row' }, p.nombre),
          h('td', { class: 'num' }, soles(p.precioMinorista)),
          h('td', { class: 'num' }, p.precioMayorista != null ? `${soles(p.precioMayorista)} (≥ ${p.cantidadMinimaMayorista})` : '—'),
          h('td', { class: 'num' }, p.stockActual),
          h('td', {}, p.activo ? 'Publicado' : 'Oculto'),
          h('td', {}, h('a', { href: `#/panel/producto/${p.idProducto}`, 'aria-label': `Editar ${p.nombre}` }, 'Editar')),
        ))),
      ))
      : vacio('Aún no publicas productos.'),
  );
}

export async function vistaFormularioProducto({ coincidencias: [idTexto] }) {
  const esNuevo = idTexto === 'nuevo';
  const [categorias, propios] = await Promise.all([api('/categorias'), esNuevo ? [] : api('/productor/productos')]);
  const p = esNuevo ? {} : propios.find((x) => String(x.idProducto) === idTexto);
  if (!esNuevo && !p) return h('div', {}, titulo('Producto no encontrado'), h('a', { href: '#/panel/productos' }, 'Volver a mis productos'));

  const idVista = nuevoId('vista');
  const previa = h('img', { id: idVista, class: 'vista-previa', alt: '', hidden: !p.imagenUrl, src: p.imagenUrl || null });

  const form = h('form', { class: 'tarjeta formulario-ancho', novalidate: true, 'data-testid': 'form-producto' },
    campo({ etiqueta: 'Nombre del producto', nombre: 'nombre', valor: p.nombre, requerido: true, atributos: { maxlength: 120 } }),
    campo({ etiqueta: 'Descripción', nombre: 'descripcion', tipo: 'textarea', valor: p.descripcion, requerido: true,
      ayuda: 'Cuenta cómo se hace, materiales y medidas.', atributos: { maxlength: 1000 } }),
    h('div', { class: 'fila-campos' },
      campo({ etiqueta: 'Categoría', nombre: 'idCategoria', tipo: 'select', valor: p.categoria?.idCategoria || '', requerido: true,
        opciones: [['', 'Selecciona'], ...categorias.map((c) => [c.idCategoria, c.nombreCategoria])] }),
      campo({ etiqueta: 'Stock disponible (unidades)', nombre: 'stockActual', tipo: 'number', valor: p.stockActual ?? '', requerido: true, atributos: { min: 0, step: 1, inputmode: 'numeric' } }),
    ),
    campo({ etiqueta: 'Precio minorista por unidad (S/)', nombre: 'precioMinorista', tipo: 'number', valor: p.precioMinorista ?? '', requerido: true, atributos: { min: '0.01', step: '0.01', inputmode: 'decimal' } }),
    h('fieldset', { class: 'campo tarjeta' },
      h('legend', {}, 'Venta mayorista (opcional)'),
      h('p', { class: 'ayuda' }, 'Si alguien compra la cantidad mínima o más, pagará el precio mayorista. Deja ambos vacíos si no vendes por mayor.'),
      h('div', { class: 'fila-campos' },
        campo({ etiqueta: 'Precio mayorista por unidad (S/)', nombre: 'precioMayorista', tipo: 'number', valor: p.precioMayorista ?? '', atributos: { min: '0.01', step: '0.01', inputmode: 'decimal' } }),
        campo({ etiqueta: 'Cantidad mínima mayorista', nombre: 'cantidadMinimaMayorista', tipo: 'number', valor: p.cantidadMinimaMayorista ?? '', atributos: { min: 2, step: 1, inputmode: 'numeric' } }),
      ),
    ),
    campo({ etiqueta: 'Foto del producto (JPG o PNG, máx. 2 MB)', nombre: 'imagen', tipo: 'file', atributos: { accept: 'image/jpeg,image/png' } }),
    previa,
    campo({ etiqueta: 'Descripción de la foto para personas ciegas', nombre: 'textoAlternativo', tipo: 'textarea', valor: p.textoAlternativo, requerido: true,
      ayuda: 'Describe lo que se ve: forma, colores y detalles. Los lectores de pantalla leerán este texto.', atributos: { maxlength: 250 } }),
    esNuevo ? null : h('div', { class: 'campo' }, h('label', {}, h('input', { type: 'checkbox', name: 'activo', checked: p.activo }), ' Mostrar en el catálogo')),
    h('div', { class: 'acciones-fila' },
      h('button', { class: 'boton', type: 'submit' }, esNuevo ? 'Publicar producto' : 'Guardar cambios'),
      h('a', { class: 'boton boton--secundario', href: '#/panel/productos' }, 'Cancelar'),
    ),
  );

  form.elements.imagen.addEventListener('change', () => {
    const archivo = form.elements.imagen.files[0];
    if (!archivo) return;
    if (archivo.size > MAX_IMAGEN || !['image/jpeg', 'image/png'].includes(archivo.type)) {
      avisar('La foto debe ser JPG o PNG y pesar como máximo 2 MB.', 'error');
      form.elements.imagen.value = '';
      return;
    }
    previa.src = URL.createObjectURL(archivo);
    previa.hidden = false;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    limpiarErrores(form);
    const datos = new FormData();
    for (const k of ['nombre', 'descripcion', 'idCategoria', 'stockActual', 'precioMinorista', 'precioMayorista', 'cantidadMinimaMayorista', 'textoAlternativo']) {
      datos.set(k, form.elements[k].value.trim());
    }
    if (!esNuevo) datos.set('activo', String(form.elements.activo.checked));
    if (form.elements.imagen.files[0]) datos.set('imagen', form.elements.imagen.files[0]);
    try {
      await api(esNuevo ? '/productor/productos' : `/productor/productos/${p.idProducto}`, { metodo: esNuevo ? 'POST' : 'PUT', formulario: datos });
      avisar(esNuevo ? 'Producto publicado.' : 'Cambios guardados.', 'exito');
      irA('#/panel/productos');
    } catch (err) {
      mostrarErrores(form, err);
    }
  });

  return h('div', {}, titulo(esNuevo ? 'Publicar producto' : `Editar: ${p.nombre}`), form);
}
