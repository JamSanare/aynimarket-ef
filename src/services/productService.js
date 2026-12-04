'use strict';
/** Gestión de productos del artesano (RF-05) con auditoría de precio/stock (RNF-06). */
const db = require('../db');
const { insertarId, marcarOrigenApi } = require('./dbUtils');
const { mapearProducto, baseProductos, COLUMNAS } = require('./catalogService');
const audit = require('./auditService');
const { validarEscalaPrecios } = require('../domain/pricing');
const { NotFoundError, ValidationError } = require('../domain/errors');

async function listarPropios(idProductor) {
  const filas = await baseProductos().where('p.idProductor', idProductor).orderBy('p.idProducto', 'desc').select(COLUMNAS);
  return filas.map(mapearProducto);
}

async function obtenerPropio(qb, idProductor, idProducto) {
  // Filtrar por dueño previene IDOR: un artesano no puede editar productos ajenos.
  const f = await baseProductos(qb).where({ 'p.idProducto': idProducto, 'p.idProductor': idProductor }).first(COLUMNAS);
  if (!f) throw new NotFoundError('Producto no encontrado');
  return mapearProducto(f);
}

async function validarCategoria(qb, idCategoria) {
  const c = await qb('categorias').where({ idCategoria, activo: true }).first('idCategoria');
  if (!c) throw new ValidationError('La categoría indicada no existe');
}

async function crear({ idProductor, idUsuario }, datos, imagenUrl) {
  validarEscalaPrecios(datos);
  return db.transaction(async (trx) => {
    await marcarOrigenApi(trx);
    await validarCategoria(trx, datos.idCategoria);
    const fila = {
      idProductor,
      idCategoria: datos.idCategoria,
      nombre: datos.nombre,
      descripcion: datos.descripcion,
      precioMinorista: datos.precioMinorista,
      precioMayorista: datos.precioMayorista ?? null,
      cantidadMinimaMayorista: datos.cantidadMinimaMayorista ?? null,
      stockActual: datos.stockActual,
      imagenUrl,
      textoAlternativo: datos.textoAlternativo,
      activo: datos.activo ?? true,
    };
    const idProducto = await insertarId(trx, 'productos', fila, 'idProducto');
    await audit.registrar(trx, audit.diferencias(null, fila, { idProducto, idUsuario, motivo: 'Alta de producto' }));
    return obtenerPropio(trx, idProductor, idProducto);
  });
}

async function actualizar({ idProductor, idUsuario }, idProducto, datos, imagenUrl) {
  return db.transaction(async (trx) => {
    await marcarOrigenApi(trx);
    const actual = await obtenerPropio(trx, idProductor, idProducto);
    const nuevo = {
      precioMinorista: datos.precioMinorista ?? actual.precioMinorista,
      precioMayorista: datos.precioMayorista !== undefined ? datos.precioMayorista : actual.precioMayorista,
      cantidadMinimaMayorista: datos.cantidadMinimaMayorista !== undefined ? datos.cantidadMinimaMayorista : actual.cantidadMinimaMayorista,
    };
    validarEscalaPrecios(nuevo);
    if (datos.idCategoria) await validarCategoria(trx, datos.idCategoria);

    const cambios = {
      ...nuevo,
      nombre: datos.nombre ?? actual.nombre,
      descripcion: datos.descripcion ?? actual.descripcion,
      idCategoria: datos.idCategoria ?? actual.categoria.idCategoria,
      stockActual: datos.stockActual ?? actual.stockActual,
      textoAlternativo: datos.textoAlternativo ?? actual.textoAlternativo,
      activo: datos.activo ?? actual.activo,
    };
    if (imagenUrl) cambios.imagenUrl = imagenUrl;

    await trx('productos').where({ idProducto, idProductor }).update(cambios);
    await audit.registrar(trx, audit.diferencias(actual, cambios, { idProducto, idUsuario, motivo: 'Edición por el productor' }));
    return obtenerPropio(trx, idProductor, idProducto);
  });
}

module.exports = { listarPropios, crear, actualizar };
