'use strict';
/** Catálogo público de productos con filtros (RF-02). Todas las consultas son parametrizadas (RNF-03). */
const db = require('../db');
const { num, bool, aISO, patronLike } = require('./dbUtils');
const { NotFoundError } = require('../domain/errors');

const COLUMNAS = [
  'p.idProducto', 'p.nombre', 'p.descripcion', 'p.precioMinorista', 'p.precioMayorista',
  'p.cantidadMinimaMayorista', 'p.stockActual', 'p.imagenUrl', 'p.textoAlternativo', 'p.activo',
  'p.fechaCreacion', 'p.idCategoria', 'c.nombreCategoria', 'c.tipo as tipoCategoria',
  'pr.idProductor', 'pr.nombreEmprendimiento', 'pr.region',
];

function mapearProducto(f) {
  return {
    idProducto: f.idProducto,
    nombre: f.nombre,
    descripcion: f.descripcion,
    precioMinorista: num(f.precioMinorista),
    precioMayorista: num(f.precioMayorista),
    cantidadMinimaMayorista: num(f.cantidadMinimaMayorista),
    stockActual: num(f.stockActual),
    imagenUrl: f.imagenUrl,
    textoAlternativo: f.textoAlternativo,
    activo: bool(f.activo),
    fechaCreacion: aISO(f.fechaCreacion),
    categoria: { idCategoria: f.idCategoria, nombre: f.nombreCategoria, tipo: f.tipoCategoria },
    productor: { idProductor: f.idProductor, nombreEmprendimiento: f.nombreEmprendimiento, region: f.region },
  };
}

function baseProductos(qb = db) {
  return qb('productos as p')
    .join('productores as pr', 'pr.idProductor', 'p.idProductor')
    .join('usuarios as u', 'u.idUsuario', 'pr.idUsuario')
    .join('categorias as c', 'c.idCategoria', 'p.idCategoria');
}

function soloVisibles(q) {
  return q.where('p.activo', true).where('u.activo', true).where('c.activo', true);
}

async function listar(filtros) {
  const q = soloVisibles(baseProductos());

  if (filtros.q) {
    const patron = patronLike(filtros.q);
    q.where((w) => w
      .whereRaw("LOWER(p.nombre) LIKE ? ESCAPE '\\'", [patron])
      .orWhereRaw("LOWER(p.descripcion) LIKE ? ESCAPE '\\'", [patron]));
  }
  if (filtros.region) q.where('pr.region', filtros.region);
  if (filtros.idCategoria) q.where('p.idCategoria', filtros.idCategoria);
  if (filtros.precioMin != null) q.where('p.precioMinorista', '>=', filtros.precioMin);
  if (filtros.precioMax != null) q.where('p.precioMinorista', '<=', filtros.precioMax);

  const [{ total }] = await q.clone().clearSelect().count({ total: 'p.idProducto' });
  const filas = await q
    .select(COLUMNAS)
    .orderBy([{ column: 'p.nombre' }, { column: 'p.idProducto' }])
    .offset((filtros.pagina - 1) * filtros.tamanoPagina)
    .limit(filtros.tamanoPagina);

  return {
    productos: filas.map(mapearProducto),
    paginacion: {
      pagina: filtros.pagina,
      tamanoPagina: filtros.tamanoPagina,
      total: Number(total),
      totalPaginas: Math.max(1, Math.ceil(Number(total) / filtros.tamanoPagina)),
    },
  };
}

async function obtener(idProducto) {
  const f = await soloVisibles(baseProductos()).where('p.idProducto', idProducto).first(COLUMNAS);
  if (!f) throw new NotFoundError('Producto no encontrado');
  return mapearProducto(f);
}

async function categorias() {
  return db('categorias').where('activo', true).orderBy('nombreCategoria').select('idCategoria', 'nombreCategoria', 'tipo');
}

async function regiones() {
  const filas = await soloVisibles(baseProductos()).distinct('pr.region').orderBy('pr.region');
  return filas.map((f) => f.region);
}

module.exports = { listar, obtener, categorias, regiones, mapearProducto, baseProductos, COLUMNAS };
