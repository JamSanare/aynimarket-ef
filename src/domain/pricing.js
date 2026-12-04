'use strict';
/**
 * Motor de precios de AyniMarket (RF-07, HU-01, HU-02).
 *
 * Reglas:
 *  - Una línea usa el precio mayorista cuando su cantidad alcanza la cantidad
 *    mínima mayorista del producto (≥). Si no, usa el minorista.
 *  - Una orden es MAYORISTA si alguna línea tiene precio mayorista o si su
 *    subtotal SUPERA S/ 300.00 (>, según RF-07).
 *  - Comisión de plataforma: 5 % mayorista / 8 % minorista, sobre el subtotal
 *    de productos. El envío no comisiona. Liquidación = subtotal − comisión.
 *  - Envío plano: S/ 10.00 minorista / S/ 20.00 mayorista (valores de HU-02).
 */
const { aCentimos, aSoles, porcentaje } = require('./money');
const { ValidationError } = require('./errors');

const REGLAS = Object.freeze({
  UMBRAL_SUBTOTAL_MAYORISTA: 300,
  COMISION_MAYORISTA: 5,
  COMISION_MINORISTA: 8,
  ENVIO_MAYORISTA: 20,
  ENVIO_MINORISTA: 10,
});

const MAYORISTA = 'MAYORISTA';
const MINORISTA = 'MINORISTA';

function tieneEscalaMayorista(producto) {
  return producto.precioMayorista != null && producto.cantidadMinimaMayorista != null;
}

function validarCantidad(cantidad) {
  // Number.isInteger ya rechaza textos, null y NaN (Stryker mostró que typeof era redundante).
  if (!Number.isInteger(cantidad) || cantidad < 1) {
    throw new ValidationError('La cantidad debe ser un número entero mayor o igual a 1');
  }
}

/** Calcula precio unitario y subtotal de una línea según la escala del producto. */
function calcularLinea(producto, cantidad) {
  validarCantidad(cantidad);
  const esMayorista = tieneEscalaMayorista(producto) && cantidad >= producto.cantidadMinimaMayorista;
  const precioCent = aCentimos(esMayorista ? producto.precioMayorista : producto.precioMinorista);
  const subtotalCent = precioCent * cantidad;
  return {
    idProducto: producto.idProducto,
    nombre: producto.nombre,
    cantidad,
    tipoPrecio: esMayorista ? MAYORISTA : MINORISTA,
    precioUnitario: aSoles(precioCent),
    subtotalLinea: aSoles(subtotalCent),
    _subtotalCent: subtotalCent,
  };
}

/**
 * Calcula todos los montos de una orden de un mismo productor.
 * @param {{producto: object, cantidad: number}[]} items
 */
function calcularOrden(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ValidationError('La orden debe tener al menos un producto');
  }

  const lineasInternas = items.map(({ producto, cantidad }) => calcularLinea(producto, cantidad));
  const subtotalCent = lineasInternas.reduce((acc, l) => acc + l._subtotalCent, 0);

  const algunaLineaMayorista = lineasInternas.some((l) => l.tipoPrecio === MAYORISTA);
  const superaUmbral = subtotalCent > aCentimos(REGLAS.UMBRAL_SUBTOTAL_MAYORISTA);
  const tipoOrden = algunaLineaMayorista || superaUmbral ? MAYORISTA : MINORISTA;

  const pct = tipoOrden === MAYORISTA ? REGLAS.COMISION_MAYORISTA : REGLAS.COMISION_MINORISTA;
  const envioCent = aCentimos(tipoOrden === MAYORISTA ? REGLAS.ENVIO_MAYORISTA : REGLAS.ENVIO_MINORISTA);
  const comisionCent = porcentaje(subtotalCent, pct);

  return {
    lineas: lineasInternas.map(({ _subtotalCent, ...l }) => l),
    tipoOrden,
    subtotal: aSoles(subtotalCent),
    porcentajeComision: pct,
    montoComisionPlataforma: aSoles(comisionCent),
    montoLiquidacionProductor: aSoles(subtotalCent - comisionCent),
    montoEnvio: aSoles(envioCent),
    montoTotal: aSoles(subtotalCent + envioCent),
  };
}

/** Valida la coherencia de la escala de precios al publicar/editar un producto. */
function validarEscalaPrecios({ precioMinorista, precioMayorista, cantidadMinimaMayorista }) {
  if (!(Number(precioMinorista) > 0)) {
    throw new ValidationError('El precio minorista debe ser mayor a 0');
  }
  const tienePrecio = precioMayorista != null;
  const tieneCantidad = cantidadMinimaMayorista != null;
  if (tienePrecio !== tieneCantidad) {
    throw new ValidationError('Para venta mayorista indique ambos: precio mayorista y cantidad mínima');
  }
  if (!tienePrecio) return;
  if (!(Number(precioMayorista) > 0 && Number(precioMayorista) < Number(precioMinorista))) {
    throw new ValidationError('El precio mayorista debe ser mayor a 0 y menor que el precio minorista');
  }
  if (!Number.isInteger(cantidadMinimaMayorista) || cantidadMinimaMayorista < 2) {
    throw new ValidationError('La cantidad mínima mayorista debe ser un entero de al menos 2 unidades');
  }
}

/**
 * Sugerencia para el comprador (HU-01): cuántas unidades le faltan a una línea
 * minorista para alcanzar el precio mayorista y cuánto ahorraría al llegar.
 * Devuelve null si el producto no tiene escala o la línea ya es mayorista.
 * Desarrollada con TDD (CP-TDD-01, reports/tdd/).
 */
function sugerirMayorista(producto, cantidad) {
  validarCantidad(cantidad);
  const minima = producto.cantidadMinimaMayorista;
  if (!tieneEscalaMayorista(producto) || cantidad >= minima) return null;
  const difUnitariaCent = aCentimos(producto.precioMinorista) - aCentimos(producto.precioMayorista);
  return {
    faltan: minima - cantidad,
    cantidadMinimaMayorista: minima,
    precioMayorista: producto.precioMayorista,
    ahorro: aSoles(difUnitariaCent * minima),
  };
}

module.exports = { REGLAS, MAYORISTA, MINORISTA, calcularLinea, calcularOrden, validarEscalaPrecios, tieneEscalaMayorista, sugerirMayorista };
