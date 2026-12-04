'use strict';
/** RF-03: gestión del carrito validando disponibilidad contra stock real. HU-01 en API. */
const { app, db, request, prepararBD, token, idProducto, auth, evidencia, resp } = require('./helpers');

let t;
let torito;
let retablo;

beforeAll(async () => {
  await prepararBD();
  t = await token('comprador');
  torito = await idProducto('Torito de Pucará');
  retablo = await idProducto('Retablo Ayacuchano');
});
beforeEach(() => db('carrito_items').del());
afterAll(() => db.destroy());

const agregar = (idProd, cantidad) => request(app).post('/api/carrito/items').set(auth(t)).send({ idProducto: idProd, cantidad });

describe('carrito de compras', () => {
  test('HU-01 Esc. 01: 12 Toritos → precio mayorista S/ 32.00, subtotal S/ 384.00', async () => {
    const res = await agregar(torito, 12);
    evidencia('CP-HU01-01', { peticion: { metodo: 'POST', ruta: '/api/carrito/items', cuerpo: { idProducto: torito, cantidad: 12 } }, respuesta: { status: res.status, linea: res.body.items[0] } });
    expect(res.status).toBe(201);
    expect(res.body.items[0]).toMatchObject({ cantidad: 12, tipoPrecio: 'MAYORISTA', precioUnitario: 32, subtotalLinea: 384 });
  });

  test('HU-01 Esc. 02: 11 Toritos → precio minorista S/ 45.00, subtotal S/ 495.00', async () => {
    const res = await agregar(torito, 11);
    evidencia('CP-HU01-02', { peticion: { metodo: 'POST', ruta: '/api/carrito/items', cuerpo: { idProducto: torito, cantidad: 11 } }, respuesta: { status: res.status, linea: res.body.items[0], grupo: res.body.grupos[0] } });
    expect(res.body.items[0]).toMatchObject({ tipoPrecio: 'MINORISTA', precioUnitario: 45, subtotalLinea: 495 });
    // 495 > 300: la orden igual es mayorista por subtotal (RF-07), aunque la línea no tenga precio mayorista.
    expect(res.body.grupos[0]).toMatchObject({ tipoOrden: 'MAYORISTA', porcentajeComision: 5 });
  });

  test('CP-TDD-01: la línea minorista informa cuántas unidades faltan para el precio mayorista', async () => {
    const res = await agregar(torito, 11);
    evidencia('CP-TDD-01', { peticion: { metodo: 'POST', ruta: '/api/carrito/items', cuerpo: { idProducto: torito, cantidad: 11 } }, respuesta: { status: res.status, sugerencia: res.body.items[0].sugerenciaMayorista } });
    expect(res.body.items[0].sugerenciaMayorista).toEqual({ faltan: 1, cantidadMinimaMayorista: 12, precioMayorista: 32, ahorro: 156 });
    const mayorista = await agregar(torito, 1); // 12 en total
    expect(mayorista.body.items[0].sugerenciaMayorista).toBeNull();
  });

  test('agregar el mismo producto acumula la cantidad y recalcula la escala', async () => {
    await agregar(torito, 6);
    const res = await agregar(torito, 6);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ cantidad: 12, tipoPrecio: 'MAYORISTA' });
  });

  test('no permite agregar más unidades que el stock existente', async () => {
    const res = await agregar(retablo, 6); // stock 5
    evidencia('CP-RF03-01', { peticion: { metodo: 'POST', ruta: '/api/carrito/items', cuerpo: { idProducto: retablo, cantidad: 6 } }, respuesta: resp(res), stockEnBD: 5 });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('STOCK_INSUFICIENTE');
    expect(res.body.error.mensaje).toMatch(/5 unidades/);
    expect(await db('carrito_items').count({ n: '*' })).toEqual([{ n: 0 }]);
  });

  test('la acumulación tampoco puede superar el stock', async () => {
    await agregar(retablo, 4);
    const res = await agregar(retablo, 2);
    expect(res.status).toBe(409);
  });

  test.each([0, -3, 2.5, 'doce'])('cantidad inválida %p → 400', async (cantidad) => {
    expect((await agregar(torito, cantidad)).status).toBe(400);
  });

  test('producto inexistente o inactivo → 404', async () => {
    expect((await agregar(9999, 1)).status).toBe(404);
    await db('productos').where({ idProducto: retablo }).update({ activo: false });
    expect((await agregar(retablo, 1)).status).toBe(404);
    await db('productos').where({ idProducto: retablo }).update({ activo: true });
  });

  test('modificar cantidad valida contra el stock', async () => {
    await agregar(retablo, 1);
    const ok = await request(app).put(`/api/carrito/items/${retablo}`).set(auth(t)).send({ cantidad: 5 });
    expect(ok.status).toBe(200);
    expect(ok.body.items[0].cantidad).toBe(5);
    const mal = await request(app).put(`/api/carrito/items/${retablo}`).set(auth(t)).send({ cantidad: 6 });
    expect(mal.status).toBe(409);
  });

  test('modificar o eliminar un producto que no está en el carrito → 404', async () => {
    expect((await request(app).put(`/api/carrito/items/${torito}`).set(auth(t)).send({ cantidad: 1 })).status).toBe(404);
    expect((await request(app).delete(`/api/carrito/items/${torito}`).set(auth(t))).status).toBe(404);
  });

  test('eliminar un producto y vaciar el carrito', async () => {
    await agregar(torito, 1);
    await agregar(retablo, 1);
    const sinTorito = await request(app).delete(`/api/carrito/items/${torito}`).set(auth(t));
    expect(sinTorito.body.items.map((i) => i.idProducto)).toEqual([retablo]);
    const vacio = await request(app).delete('/api/carrito').set(auth(t));
    expect(vacio.body.items).toEqual([]);
    expect(vacio.body.puedeConfirmar).toBe(false);
  });

  test('agrupa por artesano: cada grupo tiene su propio envío y comisión', async () => {
    await agregar(torito, 1);   // Puno, S/ 45
    await agregar(retablo, 1);  // Ayacucho, S/ 120
    const res = await request(app).get('/api/carrito').set(auth(t));
    expect(res.body.grupos).toHaveLength(2);
    expect(res.body.totales).toEqual({ cantidadItems: 2, subtotal: 165, envio: 20, total: 185 });
  });

  test('marca líneas no disponibles si el stock bajó después de agregarlas', async () => {
    await agregar(retablo, 3);
    await db('productos').where({ idProducto: retablo }).update({ stockActual: 2 });
    const res = await request(app).get('/api/carrito').set(auth(t));
    expect(res.body.items[0].disponible).toBe(false);
    expect(res.body.puedeConfirmar).toBe(false);
    await db('productos').where({ idProducto: retablo }).update({ stockActual: 5 });
  });

  test('cada comprador ve solo su carrito', async () => {
    await agregar(torito, 2);
    const res = await request(app).post('/api/auth/registro').send({
      rol: 'COMPRADOR', nombres: 'Otro', email: 'otro-carrito@correo.pe', password: 'Prueba1234',
    });
    const ajeno = await request(app).get('/api/carrito').set(auth(res.body.token));
    expect(ajeno.body.items).toEqual([]);
  });
});
