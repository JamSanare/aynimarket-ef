'use strict';
/**
 * Toda la aritmética monetaria se hace en céntimos enteros para evitar
 * errores de coma flotante (0.1 + 0.2 ≠ 0.3).
 */

function aCentimos(soles) {
  const n = Number(soles);
  if (!Number.isFinite(n) || n < 0) {
    throw new TypeError(`Monto inválido: ${soles}`);
  }
  return Math.round(n * 100);
}

function aSoles(centimos) {
  return centimos / 100;
}

/** Porcentaje de un monto en céntimos, redondeado half-up al céntimo. */
function porcentaje(centimos, pct) {
  return Math.round((centimos * pct) / 100);
}

module.exports = { aCentimos, aSoles, porcentaje };
