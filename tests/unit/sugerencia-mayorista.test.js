'use strict';
/**
 * CP-TDD-01 · Sugerencia de compra mayorista (HU-01, RF-07).
 * Ciclo TDD documentado en reports/tdd/ (Red → Green → Refactor, 13/11/2026).
 * La regla vivía solo en el frontend (public/js/vistas/carrito.js) y sin pruebas:
 * "Agrega N más para pagar S/ X c/u". Se lleva al dominio guiado por estas pruebas.
 */
const { sugerirMayorista } = require('../../src/domain/pricing');
const { ValidationError } = require('../../src/domain/errors');

const torito = { idProducto: 1, precioMinorista: 45, precioMayorista: 32, cantidadMinimaMayorista: 12 };

describe('sugerirMayorista – cuántas unidades faltan para el precio mayorista', () => {
  test('positivo: con 11 Toritos faltan 1 y el ahorro al llegar a 12 es S/ 156.00', () => {
    expect(sugerirMayorista(torito, 11)).toEqual({
      faltan: 1,
      cantidadMinimaMayorista: 12,
      precioMayorista: 32,
      ahorro: 156, // 12 × (45 − 32)
    });
  });

  test('positivo: con 1 unidad faltan 11', () => {
    expect(sugerirMayorista(torito, 1).faltan).toBe(11);
  });

  test('límite: con exactamente 12 unidades ya es mayorista y no hay sugerencia', () => {
    expect(sugerirMayorista(torito, 12)).toBeNull();
  });

  test('límite: por encima de la cantidad mínima tampoco hay sugerencia', () => {
    expect(sugerirMayorista(torito, 13)).toBeNull();
  });

  test('negativo: un producto sin escala mayorista no genera sugerencia', () => {
    expect(sugerirMayorista({ idProducto: 2, precioMinorista: 20 }, 3)).toBeNull();
  });

  test('negativo: cantidad inválida lanza ValidationError', () => {
    for (const c of [0, -1, 1.5, '3', null]) {
      expect(() => sugerirMayorista(torito, c)).toThrow(ValidationError);
    }
  });

  test('exactitud monetaria: el ahorro se calcula en céntimos (3 × (8.33 − 7.50) = 2.49)', () => {
    const p = { idProducto: 3, precioMinorista: 8.33, precioMayorista: 7.5, cantidadMinimaMayorista: 3 };
    expect(sugerirMayorista(p, 2)).toEqual({ faltan: 1, cantidadMinimaMayorista: 3, precioMayorista: 7.5, ahorro: 2.49 });
  });

  test.failing('DEF-16 (abierto): no debe sugerir escala mayorista cuando stockActual < cantidadMinimaMayorista', () => {
    const retablo = { idProducto: 3, precioMinorista: 120, precioMayorista: 95, cantidadMinimaMayorista: 6, stockActual: 5 };
    expect(sugerirMayorista(retablo, 5)).toBeNull();
  });
});
