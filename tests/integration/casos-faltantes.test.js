'use strict';
/**
 * Casos de prueba del PDF original que no tenían automatización (T3):
 *  CP-18 producto sin stock · CP-21 persistencia del carrito · CP-23 expiración de sesión ·
 *  CP-24 actualización de datos del artesano · CP-25 campos vacíos en checkout.
 */
const jwt = require('jsonwebtoken');
const config = require('../../src/config');
const { app, db, request, prepararBD, token, idProducto, auth, DATOS_ENTREGA, USUARIOS, evidencia, resp } = require('./helpers');

beforeAll(async () => { await prepararBD(); });
afterAll(() => db.destroy());

describe('CP-18 · producto sin stock', () => {
  test('se lista en el catálogo con stock 0 y no admite agregarse al carrito (409)', async () => {
    const id = await idProducto('Iglesia de techo de Pucará');
    await db('productos').where({ idProducto: id }).update({ stockActual: 0 });

    const detalle = await request(app).get(`/api/productos/${id}`);
    const lista = await request(app).get('/api/productos?q=Iglesia');
    const add = await request(app).post('/api/carrito/items').set(auth(await token('comprador')))
      .send({ idProducto: id, cantidad: 1 });

    evidencia('CP-18-01', { peticion: 'GET /api/productos/:id (stock 0)', respuesta: resp(detalle), listado: resp(lista), intentoCarrito: resp(add) });
    expect(detalle.body.stockActual).toBe(0);
    expect(lista.body.productos.map((p) => p.idProducto)).toContain(id);
    expect(add.status).toBe(409);
    expect(add.body.error.codigo).toBe('STOCK_INSUFICIENTE');
    await db('productos').where({ idProducto: id }).update({ stockActual: 40 });
  });
});

describe('CP-21 · persistencia del carrito', () => {
  test('los productos siguen en el carrito tras cerrar sesión y volver a ingresar', async () => {
    const t1 = await token('comprador');
    await request(app).delete('/api/carrito').set(auth(t1));
    const idTorito = await idProducto('Torito de Pucará');
    await request(app).post('/api/carrito/items').set(auth(t1)).send({ idProducto: idTorito, cantidad: 3 });

    // Cerrar sesión = el cliente descarta el token; volver a ingresar = nuevo login.
    const t2 = await token('comprador');
    const res = await request(app).get('/api/carrito').set(auth(t2));

    evidencia('CP-21-01', { peticion: 'GET /api/carrito tras nuevo login', respuesta: resp(res) });
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual(expect.arrayContaining([
      // El ítem del carrito es plano (idProducto en el primer nivel), igual que en cart.test.js.
      expect.objectContaining({ cantidad: 3, idProducto: idTorito }),
    ]));
  });
});

describe('CP-23 · expiración de sesión (JWT)', () => {
  test('el token emitido al ingresar vence a las 8 horas', async () => {
    const res = await request(app).post('/api/auth/login').send(USUARIOS.comprador);
    const payload = jwt.decode(res.body.token);
    expect(payload.exp - payload.iat).toBe(8 * 3600); // valor de config.jwt.expiresIn por defecto
  });

  test('un token ya vencido es rechazado con 401 "Sesión inválida o expirada"', async () => {
    const vencido = jwt.sign(
      { rol: 'COMPRADOR', nombres: 'Comprador', idComprador: 1, exp: Math.floor(Date.now() / 1000) - 60 },
      config.jwt.secret,
      { subject: '1', algorithm: 'HS256' },
    );
    const res = await request(app).get('/api/carrito').set(auth(vencido));

    evidencia('CP-23-01', { peticion: 'GET /api/carrito con token vencido', respuesta: resp(res) });
    expect(res.status).toBe(401);
    expect(res.body.error.mensaje).toBe('Sesión inválida o expirada');
  });
});

describe('CP-24 · actualización de datos del artesano', () => {
  test('el artesano cambia nombre y teléfono; el cambio queda en la BD y en el perfil', async () => {
    const ta = await token('artesano');
    const res = await request(app).put('/api/productor/perfil').set(auth(ta))
      .send({ nombres: 'Cerámica Pucará Mamani Actualizada', telefono: '987654321' });
    const perfil = await request(app).get('/api/auth/perfil').set(auth(ta));
    const usuario = await db('usuarios').where({ email: USUARIOS.artesano.email }).first('idUsuario', 'nombres');
    const productor = await db('productores').where({ idUsuario: usuario.idUsuario }).first('telefono');

    evidencia('CP-24-01', { peticion: 'PUT /api/productor/perfil', respuesta: resp(res), perfilTras: resp(perfil) });
    expect(res.status).toBe(200);
    expect(usuario.nombres).toBe('Cerámica Pucará Mamani Actualizada');
    expect(productor.telefono).toBe('987654321');
    expect(perfil.body).toMatchObject({ nombres: 'Cerámica Pucará Mamani Actualizada', telefono: '987654321' });
  });

  test('rechaza un teléfono mal formado y una petición sin campos (400)', async () => {
    const ta = await token('artesano');
    const telefono = await request(app).put('/api/productor/perfil').set(auth(ta)).send({ telefono: '12345' });
    const vacio = await request(app).put('/api/productor/perfil').set(auth(ta)).send({});
    expect(telefono.status).toBe(400);
    expect(vacio.status).toBe(400);
  });

  test('un comprador no puede usar el perfil de productor (403)', async () => {
    const res = await request(app).put('/api/productor/perfil').set(auth(await token('comprador')))
      .send({ nombres: 'Intruso' });
    expect(res.status).toBe(403);
  });
});

describe('CP-25 · campos vacíos en checkout', () => {
  test('dirección o teléfono vacíos devuelven 400 señalando el campo y no crean la orden', async () => {
    const tc = await token('comprador');
    await request(app).delete('/api/carrito').set(auth(tc));
    await request(app).post('/api/carrito/items').set(auth(tc))
      .send({ idProducto: await idProducto('Torito de Pucará'), cantidad: 2 });
    const ordenesAntes = await db('ordenes_compra').count({ n: '*' });

    const sinDireccion = await request(app).post('/api/ordenes/checkout').set(auth(tc))
      .send({ ...DATOS_ENTREGA, direccionEntrega: '' });
    const sinTelefono = await request(app).post('/api/ordenes/checkout').set(auth(tc))
      .send({ ...DATOS_ENTREGA, telefono: '' });

    evidencia('CP-25-01', { peticion: 'POST /api/ordenes/checkout con dirección vacía', respuesta: resp(sinDireccion), telefonoVacio: resp(sinTelefono) });
    expect(sinDireccion.status).toBe(400);
    expect(sinDireccion.body.error.detalles.map((d) => d.campo)).toContain('direccionEntrega');
    expect(sinTelefono.status).toBe(400);
    expect(sinTelefono.body.error.detalles.map((d) => d.campo)).toContain('telefono');
    expect(await db('ordenes_compra').count({ n: '*' })).toEqual(ordenesAntes);
  });
});
