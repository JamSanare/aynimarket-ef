// Catálogo con filtros (RF-02) y tarjetas accesibles (HU-04).
import { h, soles, anunciar, avisar, campo, nuevoId } from '../dom.js';
import { api, sesion } from '../api.js';
import { imagenProducto, irA, titulo, vacio } from '../comun.js';

let enfocarResultados = false;
const FILTROS = ['q', 'region', 'idCategoria', 'precioMin', 'precioMax'];

export async function vistaCatalogo({ params }) {
  const consulta = new URLSearchParams();
  for (const k of [...FILTROS, 'pagina']) if (params.get(k)) consulta.set(k, params.get(k));

  const [datos, categorias, regiones] = await Promise.all([
    api(`/productos?${consulta}`),
    api('/categorias'),
    api('/regiones'),
  ]);

  const filtrosActivos = FILTROS.some((k) => params.get(k));
  const { total } = datos.paginacion;
  const idTituloResultados = nuevoId('resultados');
  const textoTotal = `${total} producto${total === 1 ? '' : 's'} encontrado${total === 1 ? '' : 's'}`;

  const tituloResultados = h('h2', { id: idTituloResultados, tabindex: '-1', 'data-enfocar': enfocarResultados ? '' : null },
    filtrosActivos ? 'Resultados de la búsqueda' : 'Todos los productos');
  if (enfocarResultados) anunciar(textoTotal);
  enfocarResultados = false;

  return h('div', {},
    h('section', { class: 'portada', 'aria-labelledby': 'titulo-portada' },
      titulo('Compra directo a quien lo hace', { id: 'titulo-portada' }),
      h('p', {}, 'Artesanías y productos del campo de comunidades de todo el Perú. ',
        h('strong', {}, 'Sin intermediarios: '), 'el artesano recibe entre el 92 % y el 95 % de cada venta.'),
    ),
    h('div', { class: 'catalogo' },
      formularioFiltros(params, categorias, regiones),
      h('section', { 'aria-labelledby': idTituloResultados },
        h('div', { class: 'resultados__cabecera' },
          tituloResultados,
          h('p', { 'data-testid': 'total-resultados' }, textoTotal),
        ),
        datos.productos.length
          ? h('ul', { class: 'rejilla', 'data-testid': 'rejilla-productos' }, datos.productos.map((p) => h('li', {}, tarjeta(p))))
          : vacio('No encontramos productos con esos filtros.', h('a', { class: 'boton boton--secundario', href: '#/' }, 'Ver todo el catálogo')),
        paginacion(datos.paginacion, params),
      ),
    ),
  );
}

function formularioFiltros(params, categorias, regiones) {
  const form = h('form', { class: 'tarjeta', role: 'search', 'aria-label': 'Filtrar productos' },
    campo({ etiqueta: 'Buscar', nombre: 'q', tipo: 'search', valor: params.get('q') || '', atributos: { placeholder: 'Ej.: torito, café, chalina', maxlength: 80 } }),
    campo({ etiqueta: 'Región de origen', nombre: 'region', tipo: 'select', valor: params.get('region') || '',
      opciones: [['', 'Todas las regiones'], ...regiones.map((r) => [r, r])] }),
    campo({ etiqueta: 'Categoría', nombre: 'idCategoria', tipo: 'select', valor: params.get('idCategoria') || '',
      opciones: [['', 'Todas las categorías'], ...categorias.map((c) => [c.idCategoria, c.nombreCategoria])] }),
    h('fieldset', { class: 'campo grupo-sin-borde' },
      h('legend', {}, 'Precio por unidad (S/)'),
      h('div', { class: 'fila-campos' },
        campo({ etiqueta: 'Desde', nombre: 'precioMin', tipo: 'number', valor: params.get('precioMin') || '', atributos: { min: 0, step: '0.01', inputmode: 'decimal' } }),
        campo({ etiqueta: 'Hasta', nombre: 'precioMax', tipo: 'number', valor: params.get('precioMax') || '', atributos: { min: 0, step: '0.01', inputmode: 'decimal' } }),
      ),
    ),
    h('div', { class: 'filtros__acciones' },
      h('button', { class: 'boton', type: 'submit' }, 'Aplicar filtros'),
      h('a', { class: 'boton boton--secundario', href: '#/' }, 'Limpiar'),
    ),
  );

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const nuevos = new URLSearchParams();
    for (const k of FILTROS) {
      const v = form.elements[k].value.trim();
      if (v) nuevos.set(k, v);
    }
    enfocarResultados = true;
    irA(`#/?${nuevos}`);
  });

  return h('aside', { class: 'filtros', 'aria-label': 'Filtros del catálogo' },
    h('details', { open: window.matchMedia('(min-width: 900px)').matches || FILTROS.some((k) => params.get(k)) },
      h('summary', {}, 'Filtros de búsqueda'),
      form,
    ),
  );
}

function tarjeta(p) {
  const idDesc = nuevoId('desc');
  const escala = p.precioMayorista != null;
  const etiquetaTarjeta = `${p.nombre}, ${soles(p.precioMinorista)} por unidad${escala ? `, ${soles(p.precioMayorista)} desde ${p.cantidadMinimaMayorista} unidades` : ''}, región ${p.productor.region}`;
  const stockBajo = p.stockActual > 0 && p.stockActual <= 5;

  return h('article', {
    class: 'producto', tabindex: '0', 'aria-label': etiquetaTarjeta, 'aria-describedby': idDesc, 'data-testid': 'tarjeta-producto', 'data-producto': p.nombre,
  },
  h('div', { class: 'producto__imagen' },
    imagenProducto(p),
    h('span', { class: 'producto__region' }, p.productor.region),
  ),
  h('div', { class: 'producto__cuerpo' },
    h('h3', {}, p.nombre),
    h('p', { class: 'producto__artesano' }, `${p.productor.nombreEmprendimiento} · ${p.categoria.nombre}`),
    // Descripción completa para lectores de pantalla (texto alternativo del producto).
    h('p', { id: idDesc, class: 'solo-lectores' }, p.textoAlternativo, '. ', p.descripcion),
    h('dl', { class: 'precios' },
      h('dt', {}, 'Precio por unidad'),
      h('dd', { class: 'precio' }, soles(p.precioMinorista), h('small', {}, ' c/u')),
      escala ? [h('dt', {}, 'Precio mayorista'), h('dd', { class: 'precio-mayorista' }, `${soles(p.precioMayorista)} c/u desde ${p.cantidadMinimaMayorista} unidades`)] : null,
    ),
    h('p', { class: `stock${stockBajo ? ' stock--bajo' : ''}` },
      p.stockActual === 0 ? 'Agotado' : `${stockBajo ? '¡Últimas ' : ''}${p.stockActual} unidades disponibles${stockBajo ? '!' : ''}`),
    zonaCompra(p),
  ));
}

function zonaCompra(p) {
  if (sesion.rol && sesion.rol !== 'COMPRADOR') return null;
  if (p.stockActual === 0) return h('p', { class: 'stock stock--bajo' }, 'Sin stock por ahora');

  const idCantidad = nuevoId('cantidad');
  // novalidate: el servidor responde con el stock real disponible en un mensaje claro.
  const form = h('form', { class: 'producto__comprar', novalidate: true, 'aria-label': `Comprar ${p.nombre}` },
    h('div', { class: 'campo' },
      h('label', { for: idCantidad }, 'Cantidad'),
      h('input', { id: idCantidad, name: 'cantidad', type: 'number', min: 1, max: p.stockActual, value: 1, inputmode: 'numeric', required: true, 'data-testid': 'cantidad' }),
    ),
    h('button', { class: 'boton', type: 'submit', 'aria-label': `Agregar ${p.nombre} al carrito`, 'data-testid': 'agregar-carrito' }, 'Agregar'),
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!sesion.rol) {
      avisar('Inicie sesión como comprador para agregar productos al carrito.');
      irA(`#/ingresar?volver=${encodeURIComponent('/')}`);
      return;
    }
    const cantidad = Number(form.elements.cantidad.value);
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      avisar('Ingrese una cantidad entera de al menos 1 unidad.', 'error');
      form.elements.cantidad.focus();
      return;
    }
    const boton = form.querySelector('button');
    boton.disabled = true;
    try {
      const carrito = await api('/carrito/items', { metodo: 'POST', cuerpo: { idProducto: p.idProducto, cantidad } });
      const linea = carrito.items.find((i) => i.idProducto === p.idProducto);
      const extra = linea?.tipoPrecio === 'MAYORISTA' ? ` Precio mayorista aplicado: ${soles(linea.precioUnitario)} c/u.` : '';
      avisar(`Agregado al carrito: ${cantidad} × ${p.nombre}.${extra}`, 'exito');
      window.dispatchEvent(new Event('carrito-actualizado'));
    } catch (err) {
      avisar(err.mensaje, 'error');
    } finally {
      boton.disabled = false;
    }
  });
  return form;
}

function paginacion({ pagina, totalPaginas }, params) {
  if (totalPaginas <= 1) return null;
  const enlace = (n, texto, etiqueta) => {
    const p = new URLSearchParams(params);
    p.set('pagina', n);
    return h('a', { class: 'boton boton--secundario boton--chico', href: `#/?${p}`, 'aria-label': etiqueta }, texto);
  };
  return h('nav', { class: 'paginacion', 'aria-label': 'Paginación de resultados' },
    pagina > 1 ? enlace(pagina - 1, '← Anterior', 'Página anterior') : null,
    h('span', { 'aria-current': 'page' }, `Página ${pagina} de ${totalPaginas}`),
    pagina < totalPaginas ? enlace(pagina + 1, 'Siguiente →', 'Página siguiente') : null,
  );
}
