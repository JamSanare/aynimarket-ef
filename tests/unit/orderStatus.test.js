'use strict';
/** Máquina de estados de la orden (RF-06). */
const { ESTADOS, puedeTransicionar, siguientesEstados, assertTransicion } = require('../../src/domain/orderStatus');
const { ConflictError } = require('../../src/domain/errors');

describe('máquina de estados de órdenes (RF-06)', () => {
  test('el estado inicial es "Pendiente"', () => {
    expect(ESTADOS.PENDIENTE).toBe('Pendiente');
  });

  test.each([
    ['Pendiente', 'Confirmado'],
    ['Confirmado', 'En Preparación'],
    ['En Preparación', 'Despachado'],
  ])('permite %s → %s', (desde, hacia) => {
    expect(puedeTransicionar(desde, hacia)).toBe(true);
    expect(() => assertTransicion(desde, hacia)).not.toThrow();
  });

  test.each([
    ['Pendiente', 'Despachado'],      // saltarse pasos
    ['Pendiente', 'En Preparación'],
    ['Despachado', 'Pendiente'],      // retroceder
    ['Confirmado', 'Confirmado'],     // mismo estado
    ['Despachado', 'Confirmado'],
    ['Pendiente', 'Cancelado'],       // estado inexistente
    ['Inventado', 'Confirmado'],
  ])('rechaza %s → %s', (desde, hacia) => {
    expect(puedeTransicionar(desde, hacia)).toBe(false);
    expect(() => assertTransicion(desde, hacia)).toThrow(ConflictError);
  });

  test('"Despachado" es un estado final', () => {
    expect(siguientesEstados('Despachado')).toEqual([]);
  });

  test('ofrece el siguiente estado válido para la interfaz', () => {
    expect(siguientesEstados('Pendiente')).toEqual(['Confirmado']);
  });
});

describe('robustez detectada por pruebas de mutación', () => {
  test('modificar la lista devuelta no altera la máquina de estados', () => {
    const lista = siguientesEstados('Pendiente');
    lista.push('Despachado');
    expect(siguientesEstados('Pendiente')).toEqual(['Confirmado']);
  });
  test('el error explica la transición rechazada y su código', () => {
    expect(() => assertTransicion('Pendiente', 'Despachado'))
      .toThrow('No se puede cambiar la orden de "Pendiente" a "Despachado"');
    try { assertTransicion('Pendiente', 'Despachado'); } catch (e) { expect(e.code).toBe('TRANSICION_INVALIDA'); }
  });
});
