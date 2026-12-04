'use strict';
/** RF-01: registro y autenticación con contraseñas seguras y validación de rol. */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { app, db, request, prepararBD, token, auth, evidencia } = require('./helpers');

beforeAll(prepararBD);
afterAll(() => db.destroy());

describe('POST /api/auth/registro', () => {
  test('registra un comprador y guarda la contraseña con hash bcrypt (nunca en texto plano)', async () => {
    const res = await request(app).post('/api/auth/registro').send({
      rol: 'COMPRADOR', nombres: 'Ana Prado', email: 'Ana.Prado@Correo.pe', password: 'Segura123',
    });
    expect(res.status).toBe(201);
    expect(res.body.usuario).toMatchObject({ rol: 'COMPRADOR', email: 'ana.prado@correo.pe' });
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.usuario).not.toHaveProperty('passwordHash');

    const fila = await db('usuarios').where({ email: 'ana.prado@correo.pe' }).first();
    evidencia('CP-RF01-01', { peticion: { metodo: 'POST', ruta: '/api/auth/registro', cuerpo: { rol: 'COMPRADOR', email: 'Ana.Prado@Correo.pe', password: '********' } }, respuesta: { status: res.status, usuario: res.body.usuario }, passwordHashGuardado: `${fila.passwordHash.slice(0, 7)}… (${fila.passwordHash.length} caracteres)` });
    expect(fila.passwordHash).not.toBe('Segura123');
    expect(fila.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(await bcrypt.compare('Segura123', fila.passwordHash)).toBe(true);
  });

  test('registra un productor con su emprendimiento y región', async () => {
    const res = await request(app).post('/api/auth/registro').send({
      rol: 'PRODUCTOR', nombres: 'Irwin Sare', email: 'irwin@correo.pe', password: 'Segura123',
      nombreEmprendimiento: 'Tallados Sare', region: 'La Libertad',
    });
    expect(res.status).toBe(201);
    expect(res.body.usuario).toMatchObject({ rol: 'PRODUCTOR', region: 'La Libertad', nombreEmprendimiento: 'Tallados Sare' });
    expect(res.body.usuario.idProductor).toEqual(expect.any(Number));
  });

  test('rechaza correo duplicado con 409', async () => {
    const res = await request(app).post('/api/auth/registro').send({
      rol: 'COMPRADOR', nombres: 'Otra', email: 'comprador@aynimarket.pe', password: 'Segura123',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('EMAIL_DUPLICADO');
  });

  test.each([
    ['corta', 'Ab1'],
    ['sin mayúscula', 'segura123'],
    ['sin minúscula', 'SEGURA123'],
    ['sin número', 'SeguraSegura'],
  ])('rechaza contraseña débil (%s)', async (_c, password) => {
    const res = await request(app).post('/api/auth/registro').send({
      rol: 'COMPRADOR', nombres: 'Test', email: `debil-${password}@correo.pe`, password,
    });
    expect(res.status).toBe(400);
  });

  test('no permite auto-registrarse como ADMIN (escalada de privilegios)', async () => {
    const res = await request(app).post('/api/auth/registro').send({
      rol: 'ADMIN', nombres: 'Hacker', email: 'hacker@correo.pe', password: 'Segura123',
    });
    expect(res.status).toBe(400);
  });

  test('rechaza una región inexistente para productores', async () => {
    const res = await request(app).post('/api/auth/registro').send({
      rol: 'PRODUCTOR', nombres: 'X', email: 'x@correo.pe', password: 'Segura123', nombreEmprendimiento: 'X', region: 'Atlántida',
    });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  test('credenciales válidas devuelven un JWT con el rol', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'artesano@aynimarket.pe', password: 'Artesano123' });
    expect(res.status).toBe(200);
    const payload = jwt.decode(res.body.token);
    expect(payload.rol).toBe('PRODUCTOR');
    expect(payload.idProductor).toEqual(expect.any(Number));
  });

  test('contraseña incorrecta y correo inexistente devuelven el mismo mensaje genérico', async () => {
    const a = await request(app).post('/api/auth/login').send({ email: 'artesano@aynimarket.pe', password: 'Incorrecta1' });
    const b = await request(app).post('/api/auth/login').send({ email: 'noexiste@aynimarket.pe', password: 'Incorrecta1' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.mensaje).toBe(b.body.error.mensaje);
  });

  test('un usuario desactivado no puede iniciar sesión', async () => {
    await db('usuarios').where({ email: 'tejidos@aynimarket.pe' }).update({ activo: false });
    const res = await request(app).post('/api/auth/login').send({ email: 'tejidos@aynimarket.pe', password: 'Artesano123' });
    expect(res.status).toBe(401);
  });
});

describe('control de acceso por rol', () => {
  test('sin token → 401', async () => {
    expect((await request(app).get('/api/carrito')).status).toBe(401);
  });

  test('token manipulado → 401', async () => {
    const t = await token('comprador');
    const falso = jwt.sign({ rol: 'ADMIN' }, 'otro-secreto', { subject: '1' });
    expect((await request(app).get('/api/admin/auditoria').set(auth(falso))).status).toBe(401);
    expect((await request(app).get('/api/carrito').set(auth(`${t}x`))).status).toBe(401);
  });

  test('un productor no puede usar el carrito y un comprador no puede publicar productos → 403', async () => {
    const tp = await token('artesano');
    const tc = await token('comprador');
    expect((await request(app).get('/api/carrito').set(auth(tp))).status).toBe(403);
    expect((await request(app).get('/api/productor/productos').set(auth(tc))).status).toBe(403);
    expect((await request(app).get('/api/admin/auditoria').set(auth(tc))).status).toBe(403);
  });

  test('GET /api/auth/perfil devuelve los datos del usuario', async () => {
    const res = await request(app).get('/api/auth/perfil').set(auth(await token('comprador')));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: 'comprador@aynimarket.pe', rol: 'COMPRADOR', ciudad: 'Trujillo' });
  });
});
