// Utilidades de DOM. Todo el texto se inserta con textContent: el HTML del usuario nunca se interpreta (anti-XSS).

export function h(tag, props = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = Boolean(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  agregar(el, hijos);
  return el;
}

function agregar(el, hijos) {
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
}

const moneda = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', minimumFractionDigits: 2 });
export const soles = (n) => moneda.format(Number(n) || 0);

const formatoFecha = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' });
export const fecha = (iso) => (iso ? formatoFecha.format(new Date(iso)) : '');

let contadorIds = 0;
export const nuevoId = (prefijo = 'id') => `${prefijo}-${++contadorIds}`;

/** Mensaje para lectores de pantalla (región aria-live). */
export function anunciar(texto) {
  const region = document.getElementById('anuncio');
  region.textContent = '';
  // pequeño retraso para que el lector detecte el cambio aunque el texto se repita
  setTimeout(() => { region.textContent = texto; }, 60);
}

let temporizador;
/** Aviso visible (y anunciado, porque el contenedor tiene role="alert"). */
export function avisar(texto, tipo = 'info') {
  const aviso = document.getElementById('aviso');
  aviso.textContent = texto;
  aviso.dataset.tipo = tipo;
  aviso.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { aviso.hidden = true; }, 5000);
}

/**
 * Campo de formulario accesible: label asociado, ayuda y error enlazados con aria-describedby.
 */
export function campo({ etiqueta, nombre, tipo = 'text', valor = '', ayuda, requerido = false, opciones, atributos = {} }) {
  const id = nuevoId(nombre);
  const idAyuda = ayuda ? `${id}-ayuda` : null;
  const idError = `${id}-error`;
  let control;
  if (tipo === 'select') {
    control = h('select', { id, name: nombre, required: requerido, ...atributos },
      opciones.map(([v, t]) => h('option', { value: v, selected: String(v) === String(valor) }, t)));
  } else if (tipo === 'textarea') {
    control = h('textarea', { id, name: nombre, required: requerido, ...atributos });
    control.value = valor ?? '';
  } else {
    control = h('input', { id, name: nombre, type: tipo, value: valor ?? '', required: requerido, ...atributos });
  }
  if (idAyuda) control.setAttribute('aria-describedby', idAyuda);
  control.dataset.idError = idError;

  return h('div', { class: 'campo', 'data-campo': nombre },
    h('label', { for: id }, etiqueta, requerido ? h('span', { 'aria-hidden': 'true' }, ' *') : null),
    ayuda ? h('p', { class: 'ayuda', id: idAyuda }, ayuda) : null,
    control,
  );
}

/** Pinta errores de validación del servidor junto a cada campo y enfoca el primero. */
export function mostrarErrores(form, error) {
  limpiarErrores(form);
  const detalles = error?.detalles || [];
  let primero = null;
  for (const { campo: nombre, mensaje } of detalles) {
    const control = form.elements[nombre];
    if (!control || !control.dataset) continue;
    const contenedor = control.closest('.campo');
    const p = h('p', { class: 'error-campo', id: control.dataset.idError }, mensaje);
    contenedor.append(p);
    control.setAttribute('aria-invalid', 'true');
    const prev = control.getAttribute('aria-describedby');
    control.setAttribute('aria-describedby', [prev, p.id].filter(Boolean).join(' '));
    primero = primero || control;
  }
  const resumen = h('div', { class: 'mensaje mensaje--error', role: 'alert', 'data-resumen-error': '' },
    error?.mensaje || 'Revise los datos ingresados.');
  form.prepend(resumen);
  (primero || resumen).focus?.();
  if (!primero) resumen.setAttribute('tabindex', '-1');
}

export function limpiarErrores(form) {
  form.querySelectorAll('.error-campo, [data-resumen-error]').forEach((n) => n.remove());
  form.querySelectorAll('[aria-invalid]').forEach((c) => {
    c.removeAttribute('aria-invalid');
    const idErr = c.dataset.idError;
    const desc = (c.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== idErr).join(' ');
    if (desc) c.setAttribute('aria-describedby', desc); else c.removeAttribute('aria-describedby');
  });
}
