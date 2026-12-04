'use strict';
/**
 * Pruebas de regresión de defectos reales encontrados en las pruebas GRANDES (Fase C, 04/12/2026).
 *
 * Igual que tests/integration/robustez.test.js, cada defecto abierto se documenta con
 * `test.failing(...)`: afirma el comportamiento correcto que hoy falla. Cuando se corrija
 * el código en src/, Jest avisará para pasarlo a `test(...)`.
 */
const { app, db, request, prepararBD, token, idProducto, auth } = require('./helpers');

let tkComprador;
let tkAdmin;
let torito;

beforeAll(async () => {
  await prepararBD();
  tkComprador = await token('comprador');
  tkAdmin = await token('admin');
  torito = await idProducto('Torito de Pucará');
});
afterAll(() => db.destroy());

describe('pruebas grandes (Fase C) · defectos reales conocidos (abiertos)', () => {
  test.failing('CP-VOL-02 / DEF-17: acumular más de 10 000 unidades en el carrito mediante POST sucesivos debe rechazarse con 400', async () => {
    await db('productos').where({ idProducto: torito }).update({ stockActual: 100000 });
    await request(app).delete('/api/carrito').set(auth(tkComprador));
    const r1 = await request(app).post('/api/carrito/items').set(auth(tkComprador)).send({ idProducto: torito, cantidad: 10000 });
    expect(r1.status).toBe(201);
    const r2 = await request(app).post('/api/carrito/items').set(auth(tkComprador)).send({ idProducto: torito, cantidad: 1 });
    expect(r2.status).toBe(400);
  });

  test.failing('CP-VOL-08 / DEF-18: registros simultáneos con el mismo correo deben responder 201 o 409, nunca 500', async () => {
    const email = `carrera-${Date.now()}@test.pe`;
    const body = { rol: 'COMPRADOR', nombres: 'Carrera Concurrente', email, password: 'Password1' };
    const respuestas = await Promise.all(
      Array.from({ length: 10 }, () => request(app).post('/api/auth/registro').send(body)),
    );
    const codigos = respuestas.map((r) => r.status);
    expect(codigos.filter((c) => c === 500)).toHaveLength(0);
    expect(codigos.filter((c) => c === 201)).toHaveLength(1);
  });

  test.failing('CP-VOL-09 / DEF-19: GET /api/admin/auditoria debe filtrar por ?idUsuario cuando se solicita', async () => {
    const uAdmin = await db('usuarios').where({ email: 'admin@aynimarket.pe' }).first('idUsuario');
    const uArt = await db('usuarios').where({ email: 'artesano@aynimarket.pe' }).first('idUsuario');
    await db('auditoria_productos').insert([
      { idProducto: torito, idUsuario: uAdmin.idUsuario, campo: 'stockActual', valorAnterior: '10', valorNuevo: '9', motivo: 'Test DEF-19 admin' },
      { idProducto: torito, idUsuario: uArt.idUsuario, campo: 'stockActual', valorAnterior: '9', valorNuevo: '8', motivo: 'Test DEF-19 artesano' },
    ]);
    const res = await request(app).get(`/api/admin/auditoria?idUsuario=${uArt.idUsuario}`).set(auth(tkAdmin));
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body.every((f) => f.email === 'artesano@aynimarket.pe')).toBe(true);
  });
});
