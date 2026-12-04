// Carrito (RF-03, HU-01) y checkout (RF-04, HU-02).
import { h, soles, avisar, anunciar, campo, mostrarErrores, limpiarErrores, nuevoId } from '../dom.js';
import { api } from '../api.js';
import { imagenProducto, irA, titulo, vacio } from '../comun.js';

export async function vistaCarrito() {
  const carrito = await api('/carrito');
  const contenedor = h('div', {});
  pintarCarrito(contenedor, carrito);
  return contenedor;
}

function pintarCarrito(contenedor, carrito) {
  if (!carrito.items.length) {
    contenedor.replaceChildren(
      titulo('Tu carrito'),
      vacio('Tu carrito está vacío.', h('a', { class: 'boton', href: '#/' }, 'Explorar el catálogo')),
    );
    return;
  }

  const refrescar = async (promesa, mensaje) => {
    try {
      const nuevo = await promesa;
      pintarCarrito(contenedor, nuevo);
      window.dispatchEvent(new Event('carrito-actualizado'));
      if (mensaje) anunciar(mensaje);
      contenedor.querySelector('h1').focus();
    } catch (err) {
      avisar(err.mensaje, 'error');
    }
  };

  const grupos = carrito.grupos.map((g) => {
    const lineas = carrito.items.filter((i) => i.idProductor === g.idProductor);
    const idTitulo = nuevoId('grupo');
    return h('section', { class: 'tarjeta grupo-artesano', 'aria-labelledby': idTitulo },
      h('header', {},
        h('h2', { id: idTitulo }, `${g.nombreEmprendimiento}`),
        h('span', {}, g.region, ' · ', g.tipoOrden === 'MAYORISTA' ? 'Pedido mayorista' : 'Pedido minorista'),
      ),
      lineas.map((l) => lineaCarrito(l, refrescar)),
    );
  });

  contenedor.replaceChildren(
    titulo('Tu carrito'),
    h('div', { class: 'dos-columnas' },
      h('div', {}, grupos),
      resumen(carrito, h('a', {
        class: 'boton boton--ancho',
        href: carrito.puedeConfirmar ? '#/checkout' : null,
        role: carrito.puedeConfirmar ? null : 'link',
        'aria-disabled': carrito.puedeConfirmar ? null : 'true',
        'data-testid': 'ir-checkout',
      }, 'Continuar con la compra')),
    ),
  );
}

function lineaCarrito(l, refrescar) {
  const idCantidad = nuevoId('cant');
  const form = h('form', { class: 'linea__controles', 'aria-label': `Cantidad de ${l.nombre}` },
    h('div', { class: 'campo' },
      h('label', { for: idCantidad }, 'Cantidad'),
      h('input', { id: idCantidad, name: 'cantidad', type: 'number', min: 1, max: l.stockActual, value: l.cantidad, inputmode: 'numeric', required: true }),
    ),
    h('button', { class: 'boton boton--secundario boton--chico', type: 'submit', 'aria-label': `Actualizar cantidad de ${l.nombre}` }, 'Actualizar'),
    h('button', {
      class: 'boton boton--peligro boton--chico', type: 'button', 'aria-label': `Quitar ${l.nombre} del carrito`,
      onClick: () => refrescar(api(`/carrito/items/${l.idProducto}`, { metodo: 'DELETE' }), `${l.nombre} se quitó del carrito`),
    }, 'Quitar'),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const cantidad = Number(form.elements.cantidad.value);
    refrescar(api(`/carrito/items/${l.idProducto}`, { metodo: 'PUT', cuerpo: { cantidad } }), `Cantidad de ${l.nombre} actualizada a ${cantidad}`);
  });

  const faltan = l.cantidadMinimaMayorista && l.tipoPrecio === 'MINORISTA' ? l.cantidadMinimaMayorista - l.cantidad : null;

  return h('article', { class: 'linea', 'data-testid': 'linea-carrito', 'data-producto': l.nombre },
    imagenProducto(l, { categoria: l.categoria }),
    h('div', { class: 'linea__info' },
      h('h3', {}, l.nombre),
      h('p', { class: 'stock' },
        h('span', { 'data-testid': 'precio-unitario' }, `${soles(l.precioUnitario)} c/u`),
        l.tipoPrecio === 'MAYORISTA' ? [' ', h('span', { class: 'etiqueta-mayorista', 'data-testid': 'etiqueta-mayorista' }, 'Precio Mayorista Aplicado')] : null,
      ),
      faltan > 0 ? h('p', { class: 'stock' }, `Agrega ${faltan} más para pagar ${soles(l.precioMayorista)} c/u.`) : null,
      !l.disponible ? h('p', { class: 'linea__aviso', role: 'alert' }, `Solo quedan ${l.stockActual} unidades. Reduce la cantidad para continuar.`) : null,
      h('div', { class: 'acciones-fila' },
        form,
        h('p', { class: 'linea__subtotal', 'data-testid': 'subtotal-linea' }, h('span', { class: 'solo-lectores' }, 'Subtotal: '), soles(l.subtotalLinea)),
      ),
    ),
  );
}

function resumen(carrito, accion) {
  return h('aside', { class: 'tarjeta resumen', 'aria-labelledby': 'titulo-resumen' },
    h('h2', { id: 'titulo-resumen' }, 'Resumen'),
    h('dl', {},
      h('dt', {}, `Productos (${carrito.totales.cantidadItems} u.)`), h('dd', {}, soles(carrito.totales.subtotal)),
      h('dt', {}, `Envío (${carrito.grupos.length} ${carrito.grupos.length === 1 ? 'artesano' : 'artesanos'})`), h('dd', {}, soles(carrito.totales.envio)),
      h('dt', { class: 'total' }, 'Total a pagar'), h('dd', { class: 'total', 'data-testid': 'total-carrito' }, soles(carrito.totales.total)),
    ),
    h('p', { class: 'nota' }, 'Los artesanos reciben ',
      carrito.grupos.map((g, i) => [i ? ', ' : '', h('strong', {}, soles(g.montoLiquidacionProductor))]),
      '. La plataforma retiene una comisión solidaria del 5 % (mayorista) u 8 % (minorista) para operar.'),
    accion,
  );
}

export async function vistaCheckout() {
  const [carrito, perfil] = await Promise.all([api('/carrito'), api('/auth/perfil')]);
  if (!carrito.items.length) {
    return h('div', {}, titulo('Confirmar compra'), vacio('No hay productos para comprar.', h('a', { class: 'boton', href: '#/' }, 'Ir al catálogo')));
  }

  const form = h('form', { class: 'tarjeta', novalidate: true, 'aria-labelledby': 'titulo-entrega', 'data-testid': 'form-checkout' },
    h('h2', { id: 'titulo-entrega' }, 'Datos de entrega'),
    campo({ etiqueta: 'Dirección de entrega', nombre: 'direccionEntrega', valor: perfil.direccionEntrega || '', requerido: true, atributos: { autocomplete: 'street-address', maxlength: 200 } }),
    h('div', { class: 'fila-campos' },
      campo({ etiqueta: 'Ciudad', nombre: 'ciudad', valor: perfil.ciudad || '', requerido: true, atributos: { autocomplete: 'address-level2', maxlength: 80 } }),
      campo({ etiqueta: 'Celular de contacto', nombre: 'telefono', tipo: 'tel', requerido: true, ayuda: '9 dígitos, empieza con 9', atributos: { autocomplete: 'tel-national', inputmode: 'numeric', maxlength: 9 } }),
    ),
    h('p', { class: 'mensaje mensaje--info' }, 'El pago se coordina contra entrega. Al confirmar, el stock queda reservado para ti.'),
    h('button', { class: 'boton boton--ancho', type: 'submit', 'data-testid': 'confirmar-compra' }, `Confirmar compra por ${soles(carrito.totales.total)}`),
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    limpiarErrores(form);
    const boton = form.querySelector('button[type=submit]');
    boton.disabled = true;
    boton.textContent = 'Procesando…';
    try {
      const { ordenes } = await api('/ordenes/checkout', {
        metodo: 'POST',
        cuerpo: {
          direccionEntrega: form.elements.direccionEntrega.value,
          ciudad: form.elements.ciudad.value,
          telefono: form.elements.telefono.value,
        },
      });
      window.dispatchEvent(new Event('carrito-actualizado'));
      sessionStorage.setItem('aynimarket.ultimas', JSON.stringify(ordenes.map((o) => o.codigoOrden)));
      irA(`#/orden/${ordenes[0].codigoOrden}`);
    } catch (err) {
      mostrarErrores(form, err);
      boton.disabled = false;
      boton.textContent = `Confirmar compra por ${soles(carrito.totales.total)}`;
    }
  });

  return h('div', {},
    titulo('Confirmar compra'),
    h('div', { class: 'dos-columnas' }, form, resumen(carrito, h('a', { class: 'boton boton--secundario boton--ancho', href: '#/carrito' }, 'Volver al carrito'))),
  );
}

