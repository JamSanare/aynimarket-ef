'use strict';
/**
 * Pruebas de robustez: entradas límite, abuso y concurrencia (03/12/2026).
 *
 * - `test(...)`: casos negativos que el sistema ya maneja bien (deben rechazar con 4xx).
 * - `test.failing(...)`: DEFECTOS CONOCIDOS y ABIERTOS. La prueba afirma el comportamiento correcto
 *   y hoy falla; Jest la cuenta como "pasada" mientras el defecto exista, así el pipeline no se rompe
 *   y el defecto queda documentado. Cuando alguien lo corrija, Jest avisará y habrá que cambiarla a `test(...)`.
 */
const crypto = require('crypto');
const { app, db, request, prepararBD, token, idProducto, auth, DATOS_ENTREGA, evidencia, resp } = require('./helpers');

let tk;
let torito;

beforeAll(async () => {
  await prepararBD();
  tk = await token('comprador');
  torito = await idProducto('Torito de Pucará');
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => db.destroy());

describe('robustez · entradas inválidas que el sistema rechaza correctamente', () => {
  test('CP-NEG-03: checkout con el carrito vacío responde 400 y no crea orden', async () => {
    await request(app).delete('/api/carrito').set(auth(tk));
    const res = await request(app).post('/api/ordenes/checkout').set(auth(tk)).send(DATOS_ENTREGA);
    evidencia('CP-NEG-03', { peticion: 'POST /api/ordenes/checkout con carrito vacío', respuesta: resp(res) });
    expect(res.status).toBe(400);
    expect(res.body.error.mensaje).toBe('El carrito está vacío');
  });

  test('CP-NEG-04: búsqueda de 10 000 caracteres y página de 1 000 000 productos se rechazan con 400', async () => {
    const q = await request(app).get(`/api/productos?q=${'a'.repeat(10000)}`);
    const pag = await request(app).get('/api/productos?tamanoPagina=1000000');
    evidencia('CP-NEG-04', { busquedaLarga: resp(q), paginaEnorme: resp(pag) });
    expect(q.status).toBe(400);
    expect(pag.status).toBe(400);
  });

  test('CP-NEG-05: precio con 3 decimales, precio 1e20 y stock 1e15 se rechazan con 400', async () => {
    const ta = await token('artesano');
    const base = { nombre: 'Prueba límite', descripcion: 'Producto creado por la prueba de robustez', stockActual: 5, idCategoria: 1, textoAlternativo: 'Foto de prueba del producto' };
    const crear = (extra) => request(app).post('/api/productor/productos').set(auth(ta)).send({ ...base, ...extra });
    const decimales = await crear({ precioMinorista: 10.555 });
    const enorme = await crear({ precioMinorista: 1e20 });
    const stock = await crear({ precioMinorista: 10, stockActual: 1e15 });
    evidencia('CP-NEG-05', { precio3Decimales: resp(decimales), precio1e20: resp(enorme), stock1e15: resp(stock) });
    expect([decimales.status, enorme.status, stock.status]).toEqual([400, 400, 400]);
  });
});

describe('robustez · defectos conocidos (abiertos)', () => {
  test.failing('CP-NEG-01 / DEF-11: un cuerpo JSON de 200 KB (límite 100 KB) debe responder 413, no 500', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@a.pe', password: 'x'.repeat(200 * 1024) });
    evidencia('CP-NEG-01', { peticion: 'POST /api/auth/login con cuerpo de 200 KB', esperado: 413, respuesta: resp(res) });
    expect(res.status).toBe(413);
  });

  test.failing('CP-NEG-02 / DEF-12: un charset no soportado debe responder 415, no 500', async () => {
    const res = await request(app).post('/api/auth/login')
      .set('Content-Type', 'application/json; charset=latin9').send('{}');
    evidencia('CP-NEG-02', { peticion: 'POST /api/auth/login con Content-Type charset=latin9', esperado: 415, respuesta: resp(res) });
    expect(res.status).toBe(415);
  });

  test.failing('CP-CON-01 / DEF-13: si el código de orden aleatorio se repite, el checkout no debe fallar con 500', async () => {
    // Fuerza la colisión que la prueba de sobrecarga encontró por azar (3 bytes aleatorios por día).
    const original = crypto.randomBytes;
    jest.spyOn(crypto, 'randomBytes').mockImplementation((n, ...rest) => (n === 3 ? Buffer.from('a1b2c3', 'hex') : original(n, ...rest)));
    await request(app).delete('/api/carrito').set(auth(tk));
    await request(app).post('/api/carrito/items').set(auth(tk)).send({ idProducto: torito, cantidad: 1 });
    const primera = await request(app).post('/api/ordenes/checkout').set(auth(tk)).send(DATOS_ENTREGA);
    await request(app).post('/api/carrito/items').set(auth(tk)).send({ idProducto: torito, cantidad: 1 });
    const segunda = await request(app).post('/api/ordenes/checkout').set(auth(tk)).send(DATOS_ENTREGA);
    const carrito = await request(app).get('/api/carrito').set(auth(tk));
    evidencia('CP-CON-01', {
      peticion: 'Dos checkouts seguidos con el mismo código de orden forzado (AYN-<fecha>-A1B2C3)',
      primera: resp(primera), segunda: resp(segunda), itemsEnCarritoTrasElFallo: carrito.body.items.length,
    });
    expect(primera.status).toBe(201);
    expect(segunda.status).toBe(201);
  });
});
