'use strict';
/**
 * Checkout transaccional (RF-04, HU-02, HU-03) y gestión de órdenes (RF-06).
 *
 * El checkout es atómico: el descuento de stock usa un UPDATE condicional
 * (stockActual >= cantidad). Si cualquier línea no alcanza, se lanza un error
 * y la transacción completa hace ROLLBACK: no hay stock negativo ni órdenes a medias.
 * Se genera una orden por artesano, porque cada uno prepara y despacha lo suyo.
 */
const crypto = require('crypto');
const db = require('../db');
const { insertarId, num, aISO, marcarOrigenApi } = require('./dbUtils');
const { itemsConProducto, agruparPorProductor } = require('./cartService');
const audit = require('./auditService');
const { calcularOrden } = require('../domain/pricing');
const { ESTADOS, assertTransicion, siguientesEstados } = require('../domain/orderStatus');
const { ValidationError, ConflictError, NotFoundError } = require('../domain/errors');

const MSG_SIN_STOCK = 'Uno o más productos no cuentan con stock suficiente';

function generarCodigo() {
  const d = new Date();
  const fecha = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return `AYN-${fecha}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function checkout(usuario, { direccionEntrega, ciudad, telefono }) {
  const codigos = await db.transaction(async (trx) => {
    await marcarOrigenApi(trx);
    const items = await itemsConProducto(trx, usuario.idComprador);
    if (items.length === 0) throw new ValidationError('El carrito está vacío');
    if (items.some((it) => !it.producto.activo)) {
      throw new ConflictError('Uno o más productos ya no están disponibles', 'PRODUCTO_INACTIVO');
    }

    const creados = [];
    for (const [idProductor, its] of agruparPorProductor(items)) {
      // Precios del momento de la compra: quedan congelados en detalle_orden.
      const orden = calcularOrden(its);

      const codigoOrden = generarCodigo();
      const movimientosStock = [];

      for (const { producto, cantidad } of its) {
        const afectadas = await trx('productos')
          .where('idProducto', producto.idProducto)
          .where('activo', true)
          .where('stockActual', '>=', cantidad)
          .decrement('stockActual', cantidad);
        if (afectadas === 0) throw new ConflictError(MSG_SIN_STOCK, 'STOCK_INSUFICIENTE');

        // La fila queda bloqueada por nuestra transacción: esta lectura es consistente.
        const { stockActual } = await trx('productos').where('idProducto', producto.idProducto).first('stockActual');
        movimientosStock.push({
          idProducto: producto.idProducto,
          idUsuario: usuario.idUsuario,
          campo: 'stockActual',
          valorAnterior: String(num(stockActual) + cantidad),
          valorNuevo: String(num(stockActual)),
          motivo: `Venta ${codigoOrden}`,
        });
      }

      const idOrden = await insertarId(trx, 'ordenes_compra', {
        codigoOrden,
        idComprador: usuario.idComprador,
        idProductor,
        tipoOrden: orden.tipoOrden,
        subtotal: orden.subtotal,
        porcentajeComision: orden.porcentajeComision,
        montoComisionPlataforma: orden.montoComisionPlataforma,
        montoLiquidacionProductor: orden.montoLiquidacionProductor,
        montoEnvio: orden.montoEnvio,
        montoTotal: orden.montoTotal,
        estadoOrden: ESTADOS.PENDIENTE,
        direccionEntrega,
        ciudadEntrega: ciudad,
        telefonoContacto: telefono,
      }, 'idOrden');

      await trx('detalle_orden').insert(orden.lineas.map((l) => ({
        idOrden,
        idProducto: l.idProducto,
        nombreProductoHistorico: l.nombre,
        cantidad: l.cantidad,
        precioUnitarioHistorico: l.precioUnitario,
        tipoPrecio: l.tipoPrecio,
        subtotalLinea: l.subtotalLinea,
      })));

      await audit.registrar(trx, movimientosStock);

      creados.push(codigoOrden);
    }

    await trx('carrito_items').where({ idComprador: usuario.idComprador }).del();

    // Guarda la dirección como predeterminada del comprador.
    await trx('compradores').where({ idComprador: usuario.idComprador }).update({ direccionEntrega, ciudad });
    return creados;
  });

  return Promise.all(codigos.map((c) => obtenerPorCodigo({ idComprador: usuario.idComprador }, c)));
}

function mapearOrden(o) {
  return {
    idOrden: o.idOrden,
    codigoOrden: o.codigoOrden,
    fechaOrden: aISO(o.fechaOrden),
    tipoOrden: o.tipoOrden,
    subtotal: num(o.subtotal),
    porcentajeComision: num(o.porcentajeComision),
    montoComisionPlataforma: num(o.montoComisionPlataforma),
    montoLiquidacionProductor: num(o.montoLiquidacionProductor),
    montoEnvio: num(o.montoEnvio),
    montoTotal: num(o.montoTotal),
    estadoOrden: o.estadoOrden,
    siguientesEstados: siguientesEstados(o.estadoOrden),
    direccionEntrega: o.direccionEntrega,
    ciudadEntrega: o.ciudadEntrega,
    telefonoContacto: o.telefonoContacto,
    productor: o.nombreEmprendimiento ? { idProductor: o.idProductor, nombreEmprendimiento: o.nombreEmprendimiento, region: o.region } : undefined,
    comprador: o.nombreComprador ? { nombres: o.nombreComprador } : undefined,
  };
}

async function adjuntarDetalles(ordenes) {
  if (ordenes.length === 0) return [];
  const detalles = await db('detalle_orden')
    .whereIn('idOrden', ordenes.map((o) => o.idOrden))
    .orderBy('idDetalle')
    .select('idOrden', 'idProducto', 'nombreProductoHistorico as nombre', 'cantidad', 'precioUnitarioHistorico', 'tipoPrecio', 'subtotalLinea');
  return ordenes.map((o) => ({
    ...mapearOrden(o),
    detalles: detalles.filter((d) => d.idOrden === o.idOrden).map(({ idOrden: _idOrden, ...d }) => ({
      ...d,
      cantidad: num(d.cantidad),
      precioUnitarioHistorico: num(d.precioUnitarioHistorico),
      subtotalLinea: num(d.subtotalLinea),
    })),
  }));
}

function baseOrdenes() {
  return db('ordenes_compra as o')
    .join('productores as pr', 'pr.idProductor', 'o.idProductor')
    .join('compradores as c', 'c.idComprador', 'o.idComprador')
    .join('usuarios as uc', 'uc.idUsuario', 'c.idUsuario')
    .select('o.*', 'pr.nombreEmprendimiento', 'pr.region', 'uc.nombres as nombreComprador');
}

async function listarComprador(idComprador) {
  const filas = await baseOrdenes().where('o.idComprador', idComprador).orderBy('o.idOrden', 'desc');
  return adjuntarDetalles(filas);
}

async function obtenerPorCodigo({ idComprador }, codigoOrden) {
  // Filtrar por comprador evita IDOR: nadie ve órdenes ajenas aunque adivine el código.
  const fila = await baseOrdenes().where({ 'o.codigoOrden': codigoOrden, 'o.idComprador': idComprador }).first();
  if (!fila) throw new NotFoundError('Orden no encontrada');
  const [orden] = await adjuntarDetalles([fila]);
  return orden;
}

async function listarProductor(idProductor, { estado } = {}) {
  const q = baseOrdenes().where('o.idProductor', idProductor).orderBy('o.idOrden', 'desc');
  if (estado) q.where('o.estadoOrden', estado);
  return adjuntarDetalles(await q);
}

async function cambiarEstado(idProductor, idOrden, nuevoEstado) {
  return db.transaction(async (trx) => {
    const orden = await trx('ordenes_compra').where({ idOrden, idProductor }).first('idOrden', 'estadoOrden');
    if (!orden) throw new NotFoundError('Orden no encontrada');
    assertTransicion(orden.estadoOrden, nuevoEstado);
    // Bloqueo optimista: solo actualiza si nadie cambió el estado entre tanto.
    const n = await trx('ordenes_compra').where({ idOrden, estadoOrden: orden.estadoOrden }).update({ estadoOrden: nuevoEstado });
    if (!n) throw new ConflictError('La orden fue modificada por otra sesión. Recargue e intente de nuevo.');
    return { idOrden, estadoAnterior: orden.estadoOrden, estadoOrden: nuevoEstado, siguientesEstados: siguientesEstados(nuevoEstado) };
  });
}

async function resumenProductor(idProductor) {
  const filas = await db('ordenes_compra').where({ idProductor }).groupBy('estadoOrden')
    .select('estadoOrden')
    .count({ ordenes: 'idOrden' })
    .sum({ ventas: 'subtotal', comision: 'montoComisionPlataforma', liquidacion: 'montoLiquidacionProductor' });
  const r = { totalOrdenes: 0, ventasBrutas: 0, comisiones: 0, liquidacionNeta: 0, porEstado: {} };
  for (const f of filas) {
    r.porEstado[f.estadoOrden] = Number(f.ordenes);
    r.totalOrdenes += Number(f.ordenes);
    r.ventasBrutas += Number(f.ventas);
    r.comisiones += Number(f.comision);
    r.liquidacionNeta += Number(f.liquidacion);
  }
  for (const k of ['ventasBrutas', 'comisiones', 'liquidacionNeta']) r[k] = Math.round(r[k] * 100) / 100;
  return r;
}

module.exports = { checkout, listarComprador, obtenerPorCodigo, listarProductor, cambiarEstado, resumenProductor, MSG_SIN_STOCK };
