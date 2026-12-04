'use strict';
/** Carrito de compras (RF-03) con vista previa de precios y comisiones por artesano (RF-07). */
const db = require('../db');
const { num, bool } = require('./dbUtils');
const { calcularOrden, calcularLinea, sugerirMayorista } = require('../domain/pricing');
const { aCentimos, aSoles } = require('../domain/money');
const { NotFoundError, ConflictError } = require('../domain/errors');

const MSG_STOCK = (disp) => `Stock insuficiente: solo quedan ${disp} unidad${disp === 1 ? '' : 'es'} disponibles`;

async function itemsConProducto(qb, idComprador) {
  const filas = await qb('carrito_items as ci')
    .join('productos as p', 'p.idProducto', 'ci.idProducto')
    .join('productores as pr', 'pr.idProductor', 'p.idProductor')
    .join('categorias as c', 'c.idCategoria', 'p.idCategoria')
    .where('ci.idComprador', idComprador)
    .orderBy('ci.idCarritoItem')
    .select(
      'ci.cantidad', 'p.idProducto', 'p.nombre', 'p.precioMinorista', 'p.precioMayorista',
      'p.cantidadMinimaMayorista', 'p.stockActual', 'p.activo', 'p.imagenUrl', 'p.textoAlternativo',
      'p.idProductor', 'pr.nombreEmprendimiento', 'pr.region', 'c.nombreCategoria',
    );
  return filas.map((f) => ({
    cantidad: num(f.cantidad),
    producto: {
      idProducto: f.idProducto,
      nombre: f.nombre,
      precioMinorista: num(f.precioMinorista),
      precioMayorista: num(f.precioMayorista),
      cantidadMinimaMayorista: num(f.cantidadMinimaMayorista),
      stockActual: num(f.stockActual),
      activo: bool(f.activo),
      imagenUrl: f.imagenUrl,
      textoAlternativo: f.textoAlternativo,
      idProductor: f.idProductor,
      nombreEmprendimiento: f.nombreEmprendimiento,
      region: f.region,
      categoria: f.nombreCategoria,
    },
  }));
}

function agruparPorProductor(items) {
  const grupos = new Map();
  for (const it of items) {
    const k = it.producto.idProductor;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(it);
  }
  return grupos;
}

async function obtener(idComprador) {
  const items = await itemsConProducto(db, idComprador);

  const lineas = items.map(({ producto, cantidad }) => {
    const l = calcularLinea(producto, cantidad);
    return {
      ...l,
      imagenUrl: producto.imagenUrl,
      textoAlternativo: producto.textoAlternativo,
      categoria: producto.categoria,
      precioMinorista: producto.precioMinorista,
      precioMayorista: producto.precioMayorista,
      cantidadMinimaMayorista: producto.cantidadMinimaMayorista,
      stockActual: producto.stockActual,
      idProductor: producto.idProductor,
      nombreEmprendimiento: producto.nombreEmprendimiento,
      disponible: producto.activo && cantidad <= producto.stockActual,
      sugerenciaMayorista: sugerirMayorista(producto, cantidad),
    };
  });

  const grupos = [...agruparPorProductor(items)].map(([idProductor, its]) => {
    const orden = calcularOrden(its);
    const { lineas: _l, ...montos } = orden;
    return {
      idProductor,
      nombreEmprendimiento: its[0].producto.nombreEmprendimiento,
      region: its[0].producto.region,
      ...montos,
    };
  });

  const suma = (k) => aSoles(grupos.reduce((acc, g) => acc + aCentimos(g[k]), 0));
  return {
    items: lineas,
    grupos,
    totales: {
      cantidadItems: lineas.reduce((acc, l) => acc + l.cantidad, 0),
      subtotal: suma('subtotal'),
      envio: suma('montoEnvio'),
      total: suma('montoTotal'),
    },
    puedeConfirmar: lineas.length > 0 && lineas.every((l) => l.disponible),
  };
}

async function productoVendible(idProducto) {
  const p = await db('productos').where({ idProducto }).first('idProducto', 'stockActual', 'activo');
  if (!p || !bool(p.activo)) throw new NotFoundError('Producto no disponible');
  return { ...p, stockActual: num(p.stockActual) };
}

async function agregar(idComprador, { idProducto, cantidad }) {
  const p = await productoVendible(idProducto);
  const actual = await db('carrito_items').where({ idComprador, idProducto }).first('cantidad');
  const nueva = (actual ? num(actual.cantidad) : 0) + cantidad;
  if (nueva > p.stockActual) throw new ConflictError(MSG_STOCK(p.stockActual), 'STOCK_INSUFICIENTE');

  if (actual) {
    await db('carrito_items').where({ idComprador, idProducto }).update({ cantidad: nueva });
  } else {
    await db('carrito_items').insert({ idComprador, idProducto, cantidad: nueva });
  }
  return obtener(idComprador);
}

async function actualizar(idComprador, idProducto, cantidad) {
  const item = await db('carrito_items').where({ idComprador, idProducto }).first('idCarritoItem');
  if (!item) throw new NotFoundError('El producto no está en el carrito');
  const p = await productoVendible(idProducto);
  if (cantidad > p.stockActual) throw new ConflictError(MSG_STOCK(p.stockActual), 'STOCK_INSUFICIENTE');
  await db('carrito_items').where({ idComprador, idProducto }).update({ cantidad });
  return obtener(idComprador);
}

async function eliminar(idComprador, idProducto) {
  const n = await db('carrito_items').where({ idComprador, idProducto }).del();
  if (!n) throw new NotFoundError('El producto no está en el carrito');
  return obtener(idComprador);
}

async function vaciar(idComprador) {
  await db('carrito_items').where({ idComprador }).del();
  return obtener(idComprador);
}

module.exports = { obtener, agregar, actualizar, eliminar, vaciar, itemsConProducto, agruparPorProductor, MSG_STOCK };
