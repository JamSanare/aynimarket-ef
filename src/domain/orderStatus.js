'use strict';
/** Máquina de estados de la orden de compra (RF-06). Flujo lineal, sin retrocesos. */
const { ConflictError } = require('./errors');

const ESTADOS = Object.freeze({
  PENDIENTE: 'Pendiente',
  CONFIRMADO: 'Confirmado',
  EN_PREPARACION: 'En Preparación',
  DESPACHADO: 'Despachado',
});

const TRANSICIONES = Object.freeze({
  [ESTADOS.PENDIENTE]: [ESTADOS.CONFIRMADO],
  [ESTADOS.CONFIRMADO]: [ESTADOS.EN_PREPARACION],
  [ESTADOS.EN_PREPARACION]: [ESTADOS.DESPACHADO],
  [ESTADOS.DESPACHADO]: [],
});

function siguientesEstados(estado) {
  return TRANSICIONES[estado] ? [...TRANSICIONES[estado]] : [];
}

function puedeTransicionar(desde, hacia) {
  return siguientesEstados(desde).includes(hacia);
}

function assertTransicion(desde, hacia) {
  if (!puedeTransicionar(desde, hacia)) {
    throw new ConflictError(`No se puede cambiar la orden de "${desde}" a "${hacia}"`, 'TRANSICION_INVALIDA');
  }
}

module.exports = { ESTADOS, TRANSICIONES, siguientesEstados, puedeTransicionar, assertTransicion };
