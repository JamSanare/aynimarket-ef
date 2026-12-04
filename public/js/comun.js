import { h } from './dom.js';

const IMAGEN_CATEGORIA = {
  'Cerámica': 'ceramica',
  'Textiles': 'textiles',
  'Retablos y tallados': 'retablos',
  'Joyería y platería': 'joyeria',
  'Granos andinos': 'granos',
  'Café y cacao': 'cafe',
  'Miel y derivados': 'miel',
};

/**
 * Imagen de producto. Si el artesano subió foto, el alt es su descripción.
 * Si no, se muestra una ilustración decorativa (alt vacío) para no describir algo que no se ve.
 */
export function imagenProducto(p, { categoria } = {}) {
  const cat = categoria || p.categoria?.nombre;
  if (p.imagenUrl) {
    return h('img', { src: p.imagenUrl, alt: p.textoAlternativo, loading: 'lazy', width: 400, height: 300 });
  }
  return h('img', { src: `/img/categorias/${IMAGEN_CATEGORIA[cat] || 'ceramica'}.svg`, alt: '', loading: 'lazy', width: 400, height: 300 });
}

export function irA(ruta) {
  if (location.hash === ruta) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = ruta;
}

export function titulo(texto, extra = {}) {
  return h('h1', { tabindex: '-1', ...extra }, texto);
}

export function vacio(texto, accion) {
  return h('div', { class: 'vacio' }, h('p', {}, texto), accion || null);
}

export function mensajeError(err) {
  return h('div', { class: 'mensaje mensaje--error', role: 'alert' }, err.mensaje || 'Ocurrió un error.');
}
