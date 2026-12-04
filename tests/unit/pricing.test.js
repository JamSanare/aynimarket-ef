'use strict';
/**
 * Pruebas unitarias del motor de precios y comisiones (RF-07, HU-01, HU-02).
 * Escritas antes de la implementación siguiendo TDD (Red → Green → Refactor).
 */
const {
  calcularLinea,
  calcularOrden,
  validarEscalaPrecios,
  REGLAS,
} = require('../../src/domain/pricing');
const { ValidationError } = require('../../src/domain/errors');

const torito = {
  idProducto: 1,
  nombre: 'Torito de Pucará',
  precioMinorista: 45,
  precioMayorista: 32,
  cantidadMinimaMayorista: 12,
};

describe('calcularLinea – escala de precios (HU-01)', () => {
  test('HU-01 Esc. 01: 12 unidades aplica precio mayorista S/ 32.00 y subtotal S/ 384.00', () => {
    const linea = calcularLinea(torito, 12);
    expect(linea.tipoPrecio).toBe('MAYORISTA');
    expect(linea.precioUnitario).toBe(32);
    expect(linea.subtotalLinea).toBe(384);
  });

  test('HU-01 Esc. 02: 11 unidades mantiene precio minorista S/ 45.00 y subtotal S/ 495.00', () => {
    const linea = calcularLinea(torito, 11);
    expect(linea.tipoPrecio).toBe('MINORISTA');
    expect(linea.precioUnitario).toBe(45);
    expect(linea.subtotalLinea).toBe(495);
  });

  // Análisis de valores límite (sección 17.2): 0, 1, 11, 12, 13
  test.each([
    [1, 'MINORISTA', 45, 45],
    [11, 'MINORISTA', 45, 495],
    [12, 'MAYORISTA', 32, 384],
    [13, 'MAYORISTA', 32, 416],
  ])('BVA: cantidad %i → %s a S/ %d (subtotal S/ %d)', (cantidad, tipo, precio, subtotal) => {
    const linea = calcularLinea(torito, cantidad);
    expect(linea).toMatchObject({ tipoPrecio: tipo, precioUnitario: precio, subtotalLinea: subtotal });
  });

  test.each([0, -1, 1.5, NaN, '12', null])('BVA: cantidad inválida %p es rechazada', (cantidad) => {
    expect(() => calcularLinea(torito, cantidad)).toThrow(ValidationError);
  });

  test('producto sin escala mayorista siempre cobra precio minorista', () => {
    const sinEscala = { ...torito, precioMayorista: null, cantidadMinimaMayorista: null };
    expect(calcularLinea(sinEscala, 500)).toMatchObject({ tipoPrecio: 'MINORISTA', precioUnitario: 45 });
  });

  test('evita errores de coma flotante en precios con céntimos', () => {
    const quinua = { ...torito, precioMinorista: 10.1, precioMayorista: null, cantidadMinimaMayorista: null };
    expect(calcularLinea(quinua, 3).subtotalLinea).toBe(30.3); // 10.1 * 3 = 30.299999… en float
  });
});

describe('calcularOrden – comisión solidaria escalonada (HU-02, RF-07)', () => {
  test('HU-02 Esc. 01: orden mayorista de S/ 400 → comisión 5% = S/ 20, artesano S/ 380, total S/ 420', () => {
    const producto = { ...torito, precioMinorista: 50, precioMayorista: 40, cantidadMinimaMayorista: 10 };
    const orden = calcularOrden([{ producto, cantidad: 10 }]);
    expect(orden.subtotal).toBe(400);
    expect(orden.tipoOrden).toBe('MAYORISTA');
    expect(orden.porcentajeComision).toBe(5);
    expect(orden.montoComisionPlataforma).toBe(20);
    expect(orden.montoLiquidacionProductor).toBe(380);
    expect(orden.montoEnvio).toBe(20);
    expect(orden.montoTotal).toBe(420);
  });

  test('HU-02 Esc. 02: orden minorista de S/ 100 → comisión 8% = S/ 8, artesano S/ 92, total S/ 110', () => {
    const producto = { ...torito, precioMinorista: 25 };
    const orden = calcularOrden([{ producto, cantidad: 4 }]);
    expect(orden.subtotal).toBe(100);
    expect(orden.tipoOrden).toBe('MINORISTA');
    expect(orden.porcentajeComision).toBe(8);
    expect(orden.montoComisionPlataforma).toBe(8);
    expect(orden.montoLiquidacionProductor).toBe(92);
    expect(orden.montoEnvio).toBe(10);
    expect(orden.montoTotal).toBe(110);
  });

  test('basta un ítem con precio mayorista para que toda la orden sea mayorista', () => {
    const otro = { idProducto: 2, nombre: 'Iglesia', precioMinorista: 38, precioMayorista: 27, cantidadMinimaMayorista: 12 };
    const orden = calcularOrden([{ producto: torito, cantidad: 12 }, { producto: otro, cantidad: 1 }]);
    expect(orden.tipoOrden).toBe('MAYORISTA');
    expect(orden.lineas[1].tipoPrecio).toBe('MINORISTA'); // la línea conserva su propio precio
  });

  // Valores límite del umbral de subtotal: RF-07 exige SUPERAR S/ 300.00
  test.each([
    [299.99, 'MINORISTA', 8],
    [300.0, 'MINORISTA', 8],
    [300.01, 'MAYORISTA', 5],
  ])('BVA umbral subtotal: S/ %d → %s (%i%%)', (precio, tipo, pct) => {
    const producto = { idProducto: 9, nombre: 'Manta', precioMinorista: precio, precioMayorista: null, cantidadMinimaMayorista: null };
    const orden = calcularOrden([{ producto, cantidad: 1 }]);
    expect(orden.tipoOrden).toBe(tipo);
    expect(orden.porcentajeComision).toBe(pct);
  });

  test('la comisión se redondea al céntimo y comisión + liquidación cuadra con el subtotal', () => {
    const producto = { idProducto: 3, nombre: 'Kiwicha', precioMinorista: 8.33, precioMayorista: null, cantidadMinimaMayorista: null };
    const orden = calcularOrden([{ producto, cantidad: 7 }]); // 58.31 * 8% = 4.6648
    expect(orden.subtotal).toBe(58.31);
    expect(orden.montoComisionPlataforma).toBe(4.66);
    expect(orden.montoLiquidacionProductor).toBe(53.65);
    expect(orden.montoComisionPlataforma + orden.montoLiquidacionProductor).toBeCloseTo(orden.subtotal, 10);
  });

  test('ningún monto calculado es negativo', () => {
    const orden = calcularOrden([{ producto: torito, cantidad: 1 }]);
    for (const k of ['subtotal', 'montoComisionPlataforma', 'montoLiquidacionProductor', 'montoEnvio', 'montoTotal']) {
      expect(orden[k]).toBeGreaterThanOrEqual(0);
    }
  });

  test('rechaza una orden vacía', () => {
    expect(() => calcularOrden([])).toThrow(ValidationError);
  });

  test('las reglas de negocio están centralizadas', () => {
    expect(REGLAS).toMatchObject({ COMISION_MAYORISTA: 5, COMISION_MINORISTA: 8, UMBRAL_SUBTOTAL_MAYORISTA: 300 });
  });
});

describe('validarEscalaPrecios – publicación de productos (RF-05)', () => {
  test('acepta una escala coherente', () => {
    expect(() => validarEscalaPrecios({ precioMinorista: 45, precioMayorista: 32, cantidadMinimaMayorista: 12 })).not.toThrow();
  });

  test('acepta producto sin escala mayorista', () => {
    expect(() => validarEscalaPrecios({ precioMinorista: 45, precioMayorista: null, cantidadMinimaMayorista: null })).not.toThrow();
  });

  test.each([
    [{ precioMinorista: 0, precioMayorista: null, cantidadMinimaMayorista: null }, 'minorista'],
    [{ precioMinorista: 45, precioMayorista: 45, cantidadMinimaMayorista: 12 }, 'menor'],
    [{ precioMinorista: 45, precioMayorista: 50, cantidadMinimaMayorista: 12 }, 'menor'],
    [{ precioMinorista: 45, precioMayorista: 32, cantidadMinimaMayorista: 1 }, 'cantidad mínima'],
    [{ precioMinorista: 45, precioMayorista: 32, cantidadMinimaMayorista: null }, 'ambos'],
    [{ precioMinorista: 45, precioMayorista: null, cantidadMinimaMayorista: 12 }, 'ambos'],
  ])('rechaza escala inválida %o', (escala, fragmento) => {
    expect(() => validarEscalaPrecios(escala)).toThrow(new RegExp(fragmento, 'i'));
  });
});

/**
 * Casos agregados tras las pruebas de mutación (Stryker): cada uno mata un mutante
 * que sobrevivía, es decir, un error que las pruebas anteriores no detectaban.
 */
describe('casos límite detectados por pruebas de mutación', () => {
  const kiwicha = { idProducto: 10, nombre: 'Kiwicha', precioMinorista: 8, precioMayorista: 6, cantidadMinimaMayorista: 40 };

  test('una línea mayorista vuelve mayorista la orden aunque el subtotal NO supere S/ 300', () => {
    const orden = calcularOrden([{ producto: kiwicha, cantidad: 40 }]); // 40 × 6 = 240
    expect(orden.subtotal).toBe(240);
    expect(orden.tipoOrden).toBe('MAYORISTA');
    expect(orden.porcentajeComision).toBe(5);
  });

  test('si ninguna línea es mayorista y el subtotal no supera S/ 300, la orden es minorista', () => {
    const orden = calcularOrden([{ producto: kiwicha, cantidad: 39 }, { producto: torito, cantidad: 1 }]); // 312 + 45
    expect(orden.lineas.every((l) => l.tipoPrecio === 'MINORISTA')).toBe(true);
    const chica = calcularOrden([{ producto: kiwicha, cantidad: 10 }]); // 80
    expect(chica.tipoOrden).toBe('MINORISTA');
  });

  test.each([
    [{ precioMayorista: 6, cantidadMinimaMayorista: null }],
    [{ precioMayorista: null, cantidadMinimaMayorista: 40 }],
  ])('escala incompleta %o no aplica precio mayorista', (parcial) => {
    expect(calcularLinea({ ...kiwicha, ...parcial }, 500).tipoPrecio).toBe('MINORISTA');
  });

  test('BVA: cantidad mínima mayorista de 2 unidades es válida (límite inferior)', () => {
    expect(() => validarEscalaPrecios({ precioMinorista: 10, precioMayorista: 8, cantidadMinimaMayorista: 2 })).not.toThrow();
  });

  test.each([0, -5])('BVA: precio mayorista %d es rechazado', (precioMayorista) => {
    expect(() => validarEscalaPrecios({ precioMinorista: 10, precioMayorista, cantidadMinimaMayorista: 5 }))
      .toThrow('El precio mayorista debe ser mayor a 0 y menor que el precio minorista');
  });

  test('BVA: precio mayorista de S/ 0.01 (mínimo positivo) es válido', () => {
    expect(() => validarEscalaPrecios({ precioMinorista: 10, precioMayorista: 0.01, cantidadMinimaMayorista: 5 })).not.toThrow();
  });

  test('los mensajes de error son los que ve el usuario', () => {
    expect(() => calcularLinea(torito, 0)).toThrow('La cantidad debe ser un número entero mayor o igual a 1');
    expect(() => calcularOrden([])).toThrow('La orden debe tener al menos un producto');
    expect(() => validarEscalaPrecios({ precioMinorista: 10, precioMayorista: 8, cantidadMinimaMayorista: 1 }))
      .toThrow('La cantidad mínima mayorista debe ser un entero de al menos 2 unidades');
  });
});
