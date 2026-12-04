'use strict';
/**
 * RF-04 / HU-02 / HU-03 / RF-07: checkout transaccional, comisiones,
 * control atómico de inventario y precio histórico congelado.
 */
const { app, db, request, prepararBD, token, nuevoComprador, idProducto, auth, DATOS_ENTREGA, evidencia, resp } = require('./helpers');

beforeEach(prepararBD);
afterAll(() => db.destroy());

const agregar = (t, idProd, cantidad) => request(app).post('/api/carrito/items').set(auth(t)).send({ idProducto: idProd, cantidad });
const confirmar = (t, datos = DATOS_ENTREGA) => request(app).post('/api/ordenes/checkout').set(auth(t)).send(datos);
const stock = async (id) => (await db('productos').where({ idProducto: id }).first('stockActual')).stockActual;

/** Crea un producto con precios exactos para reproducir los escenarios de HU-02. */
async function productoDePrueba(datos) {
  const tp = await token('artesano');
  const cat = await db('categorias').first('idCategoria');
  const res = await request(app).post('/api/productor/productos').set(auth(tp)).send({
    nombre: 'Producto HU-02', descripcion: 'Producto creado para escenarios de prueba', idCategoria: cat.idCategoria,
    stockActual: 100, textoAlternativo: 'Imagen de un producto de prueba', ...datos,
  });
  return res.body.idProducto;
}

describe('HU-02: checkout con comisión escalonada solidaria', () => {
  test('Esc. 01: orden mayorista de S/ 400 → comisión S/ 20 (5 %), artesano S/ 380, total S/ 420, estado Pendiente', async () => {
    const id = await productoDePrueba({ precioMinorista: 50, precioMayorista: 40, cantidadMinimaMayorista: 10 });
    const t = await token('comprador');
    await agregar(t, id, 10);
    const res = await confirmar(t);
    evidencia('CP-HU02-01', { peticion: { metodo: 'POST', ruta: '/api/ordenes/checkout', cuerpo: DATOS_ENTREGA, carrito: '10 u. × S/ 40.00 (mayorista desde 10)' }, respuesta: resp(res) });

    expect(res.status).toBe(201);
    const [orden] = res.body.ordenes;
    expect(orden).toMatchObject({
      tipoOrden: 'MAYORISTA', subtotal: 400, porcentajeComision: 5, montoComisionPlataforma: 20,
      montoLiquidacionProductor: 380, montoEnvio: 20, montoTotal: 420, estadoOrden: 'Pendiente',
    });
    expect(orden.codigoOrden).toMatch(/^AYN-\d{8}-[0-9A-F]{6}$/);
  });

  test('Esc. 02: orden minorista de S/ 100 → comisión S/ 8 (8 %), artesano S/ 92, total S/ 110', async () => {
    const id = await productoDePrueba({ precioMinorista: 25, precioMayorista: null, cantidadMinimaMayorista: null });
    const t = await token('comprador');
    await agregar(t, id, 4);
    const res = await confirmar(t);
    evidencia('CP-HU02-02', { peticion: { metodo: 'POST', ruta: '/api/ordenes/checkout', cuerpo: DATOS_ENTREGA, carrito: '4 u. × S/ 25.00 (sin escala)' }, respuesta: resp(res) });
    const [orden] = res.body.ordenes;
    expect(orden).toMatchObject({
      tipoOrden: 'MINORISTA', subtotal: 100, montoComisionPlataforma: 8, montoLiquidacionProductor: 92, montoTotal: 110,
    });
  });
});

describe('RF-04: registro y confirmación de órdenes', () => {
  test('la orden descuenta stock, guarda el detalle y vacía el carrito', async () => {
    const t = await token('comprador');
    const torito = await idProducto('Torito de Pucará');
    await agregar(t, torito, 12);
    const res = await confirmar(t);

    expect(await stock(torito)).toBe(38);
    expect(res.body.ordenes[0].detalles).toEqual([
      expect.objectContaining({ nombre: 'Torito de Pucará', cantidad: 12, precioUnitarioHistorico: 32, tipoPrecio: 'MAYORISTA', subtotalLinea: 384 }),
    ]);
    expect((await request(app).get('/api/carrito').set(auth(t))).body.items).toEqual([]);
  });

  test('genera una orden por artesano cuando el carrito mezcla productores', async () => {
    const t = await token('comprador');
    await agregar(t, await idProducto('Torito de Pucará'), 2);
    await agregar(t, await idProducto('Retablo Ayacuchano'), 1);
    const res = await confirmar(t);
    expect(res.body.ordenes).toHaveLength(2);
    expect(res.body.ordenes.map((o) => o.productor.region).sort()).toEqual(['Ayacucho', 'Puno']);
  });

  test('carrito vacío → 400', async () => {
    expect((await confirmar(await token('comprador'))).status).toBe(400);
  });

  test.each([
    [{ ...DATOS_ENTREGA, telefono: '12345' }],
    [{ ...DATOS_ENTREGA, telefono: '849246591' }],
    [{ ...DATOS_ENTREGA, direccionEntrega: '' }],
    [{ ciudad: 'Trujillo', telefono: '949246591' }],
  ])('datos de entrega inválidos → 400 (%#)', async (datos) => {
    const t = await token('comprador');
    await agregar(t, await idProducto('Torito de Pucará'), 1);
    expect((await confirmar(t, datos)).status).toBe(400);
  });

  test('el comprador consulta sus órdenes; nadie más puede verlas (IDOR)', async () => {
    const t = await token('comprador');
    await agregar(t, await idProducto('Torito de Pucará'), 1);
    const { codigoOrden } = (await confirmar(t)).body.ordenes[0];

    const propias = await request(app).get('/api/ordenes').set(auth(t));
    expect(propias.body.map((o) => o.codigoOrden)).toEqual([codigoOrden]);
    expect((await request(app).get(`/api/ordenes/${codigoOrden}`).set(auth(t))).status).toBe(200);

    const otro = await nuevoComprador('curioso@correo.pe');
    expect((await request(app).get(`/api/ordenes/${codigoOrden}`).set(auth(otro))).status).toBe(404);
  });

  test('si un producto se desactiva antes de confirmar, el checkout falla sin efectos', async () => {
    const t = await token('comprador');
    const torito = await idProducto('Torito de Pucará');
    await agregar(t, torito, 2);
    await db('productos').where({ idProducto: torito }).update({ activo: false });
    const res = await confirmar(t);
    expect(res.status).toBe(409);
    expect(await db('ordenes_compra').count({ n: '*' })).toEqual([{ n: 0 }]);
  });
});

describe('HU-03: control estricto de inventario', () => {
  test('dos compradores piden 4 de 5 Retablos a la vez: uno gana, el otro recibe ROLLBACK', async () => {
    const retablo = await idProducto('Retablo Ayacuchano');
    const t1 = await nuevoComprador('primero@correo.pe');
    const t2 = await nuevoComprador('segundo@correo.pe');
    await agregar(t1, retablo, 4);
    await agregar(t2, retablo, 4);

    const resultados = await Promise.all([confirmar(t1), confirmar(t2)]);
    evidencia('CP-HU03-01', {
      escenario: 'Dos compradores confirman 4 de 5 Retablos Ayacuchanos simultáneamente (Promise.all)',
      respuestas: resultados.map(resp),
      stockFinal: await stock(retablo),
      ordenesCreadas: Number((await db('ordenes_compra').count({ n: '*' }))[0].n),
    });
    const estados = resultados.map((r) => r.status).sort();
    expect(estados).toEqual([201, 409]);

    const rechazo = resultados.find((r) => r.status === 409);
    expect(rechazo.body.error.mensaje).toBe('Uno o más productos no cuentan con stock suficiente');

    expect(await stock(retablo)).toBe(1);
    const [{ n }] = await db('ordenes_compra').count({ n: '*' });
    expect(Number(n)).toBe(1);
  });

  test('el ROLLBACK es total: si una línea falla, no se descuenta ninguna otra', async () => {
    const torito = await idProducto('Torito de Pucará');
    const retablo = await idProducto('Retablo Ayacuchano');
    const t = await token('comprador');
    await agregar(t, torito, 3);
    await agregar(t, retablo, 5);
    await db('productos').where({ idProducto: retablo }).update({ stockActual: 4 }); // alguien compró antes

    const res = await confirmar(t);
    expect(res.status).toBe(409);
    expect(await stock(torito)).toBe(50);   // intacto
    expect(await stock(retablo)).toBe(4);
    expect(await db('ordenes_compra').count({ n: '*' })).toEqual([{ n: 0 }]);
    expect(await db('detalle_orden').count({ n: '*' })).toEqual([{ n: 0 }]);
    expect((await request(app).get('/api/carrito').set(auth(t))).body.items).toHaveLength(2); // el carrito se conserva
  });

  test('la base de datos rechaza stock negativo aun si se salta la API (CHECK)', async () => {
    await expect(db('productos').where({ idProducto: 1 }).update({ stockActual: -1 })).rejects.toThrow(/CHECK/i);
  });
});

describe('RF-07: precio histórico congelado', () => {
  test('cambiar el precio del catálogo después de comprar no altera la orden', async () => {
    const t = await token('comprador');
    const torito = await idProducto('Torito de Pucará');
    await agregar(t, torito, 12);
    const { codigoOrden } = (await confirmar(t)).body.ordenes[0];

    const tp = await token('artesano');
    const actual = (await request(app).get(`/api/productos/${torito}`)).body;
    const upd = await request(app).put(`/api/productor/productos/${torito}`).set(auth(tp)).send({
      nombre: actual.nombre, descripcion: actual.descripcion, idCategoria: actual.categoria.idCategoria,
      precioMinorista: 60, precioMayorista: 50, cantidadMinimaMayorista: 12, stockActual: actual.stockActual,
      textoAlternativo: actual.textoAlternativo,
    });
    expect(upd.status).toBe(200);

    const orden = (await request(app).get(`/api/ordenes/${codigoOrden}`).set(auth(t))).body;
    evidencia('CP-RF07-01', { precioCatalogoDespues: { minorista: 60, mayorista: 50 }, ordenConsultadaDespues: { codigoOrden, detalle: orden.detalles[0], subtotal: orden.subtotal } });
    expect(orden.detalles[0].precioUnitarioHistorico).toBe(32);
    expect(orden.subtotal).toBe(384);
    expect(orden.montoComisionPlataforma).toBe(19.2);
  });
});
