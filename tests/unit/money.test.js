'use strict';
const { aCentimos, aSoles, porcentaje } = require('../../src/domain/money');

describe('aritmética monetaria en céntimos', () => {
  test.each([
    [45, 4500],
    [10.1, 1010],
    [0.29, 29],      // 0.29 * 100 = 28.999999… en float
    ['32.50', 3250],
  ])('aCentimos(%p) = %i', (soles, cent) => {
    expect(aCentimos(soles)).toBe(cent);
  });

  test('aSoles convierte de vuelta', () => {
    expect(aSoles(38400)).toBe(384);
    expect(aSoles(5831)).toBe(58.31);
  });

  test('porcentaje redondea al céntimo (half-up)', () => {
    expect(porcentaje(5831, 8)).toBe(466);   // 466.48
    expect(porcentaje(1250, 8)).toBe(100);
    expect(porcentaje(1006, 5)).toBe(50);    // 50.3
    expect(porcentaje(1010, 5)).toBe(51);    // 50.5 → 51
  });

  test('rechaza montos no numéricos', () => {
    expect(() => aCentimos('abc')).toThrow();
    expect(() => aCentimos(-1)).toThrow();
  });
});

describe('límites detectados por pruebas de mutación', () => {
  test('BVA: cero soles es un monto válido (límite inferior)', () => {
    expect(aCentimos(0)).toBe(0);
  });
  test('el error indica el monto inválido', () => {
    expect(() => aCentimos(-1)).toThrow('Monto inválido: -1');
  });
});
