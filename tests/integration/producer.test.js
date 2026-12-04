'use strict';
/** RF-05 (publicación con imagen), RF-06 (estados de orden) y RNF-06 (auditoría inmutable). */
const { app, db, request, prepararBD, token, idProducto, auth, DATOS_ENTREGA, evidencia } = require('./helpers');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);

let tp;
let idCategoria;

beforeAll(async () => {
  await prepararBD();
  tp = await token('artesano');
  idCategoria = (await db('categorias').where({ nombreCategoria: 'Cerámica' }).first()).idCategoria;
});
afterAll(() => db.destroy());

function formularioProducto(req, extra = {}) {
  const campos = {
    nombre: 'Jarra de cerámica Chulucanas', descripcion: 'Jarra decorada con la técnica de paleteado y ahumado.',
    idCategoria: String(idCategoria), precioMinorista: '70', precioMayorista: '55', cantidadMinimaMayorista: '6',
    stockActual: '15', textoAlternativo: 'Jarra de cerámica negra con dibujos geométricos claros', ...extra,
  };
  for (const [k, v] of Object.entries(campos)) req.field(k, v);
  return req;
}

describe('RF-05: publicación de productos', () => {
  test('publica con imagen PNG y la deja disponible en el catálogo', async () => {
    const res = await formularioProducto(request(app).post('/api/productor/productos').set(auth(tp)))
      .attach('imagen', PNG, { filename: 'jarra.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(res.body.imagenUrl).toMatch(/^\/uploads\/[0-9a-f-]+\.png$/);
    const img = await request(app).get(res.body.imagenUrl);
    expect(img.status).toBe(200);
    const catalogo = await request(app).get('/api/productos?q=chulucanas');
    expect(catalogo.body.productos).toHaveLength(1);
    evidencia('CP-RF05-01', {
      peticion: { metodo: 'POST', ruta: '/api/productor/productos', imagen: 'jarra.png (firma PNG 16 bytes)' },
      respuesta: { status: res.status, body: res.body },
      verificacionImagen: { ruta: res.body.imagenUrl, status: img.status },
      verificacionCatalogo: { consulta: '/api/productos?q=chulucanas', encontrados: catalogo.body.productos.length },
    });
  });

  test('acepta JPG', async () => {
    const res = await formularioProducto(request(app).post('/api/productor/productos').set(auth(tp)), { nombre: 'Plato JPG' })
      .attach('imagen', JPG, { filename: 'plato.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(201);
    expect(res.body.imagenUrl).toMatch(/\.jpg$/);
  });

  test('rechaza un archivo que no es JPG/PNG aunque diga image/png', async () => {
    const res = await formularioProducto(request(app).post('/api/productor/productos').set(auth(tp)))
      .attach('imagen', Buffer.from('<svg onload="alert(1)"/>'), { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(res.body.error.mensaje).toMatch(/JPG o PNG/);
  });

  test('rechaza imágenes de más de 2 MB', async () => {
    const grande = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
    const res = await formularioProducto(request(app).post('/api/productor/productos').set(auth(tp)))
      .attach('imagen', grande, { filename: 'grande.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(res.body.error.mensaje).toMatch(/2 MB/);
  });

  test.each([
    [{ precioMayorista: '80' }, /menor que el precio minorista/],
    [{ cantidadMinimaMayorista: '' }, /ambos/],
    [{ precioMinorista: '0' }, null],
    [{ precioMinorista: '10.999' }, null],
    [{ stockActual: '-1' }, null],
    [{ textoAlternativo: 'foto' }, null],
    [{ idCategoria: '999' }, /categoría/],
  ])('valida datos del producto %o', async (extra, mensaje) => {
    const res = await formularioProducto(request(app).post('/api/productor/productos').set(auth(tp)), extra);
    expect(res.status).toBe(400);
    if (mensaje) expect(res.body.error.mensaje).toMatch(mensaje);
  });

  test('lista solo los productos propios', async () => {
    const res = await request(app).get('/api/productor/productos').set(auth(tp));
    expect(res.body.every((p) => p.productor.nombreEmprendimiento === 'Cerámica Pucará Mamani')).toBe(true);
  });

  test('un artesano no puede editar productos ajenos (IDOR → 404)', async () => {
    const retablo = await idProducto('Retablo Ayacuchano');
    const res = await request(app).put(`/api/productor/productos/${retablo}`).set(auth(tp)).send({
      nombre: 'Robado', descripcion: 'Intento de modificar un producto ajeno', idCategoria, precioMinorista: 1,
      precioMayorista: null, cantidadMinimaMayorista: null, stockActual: 0, textoAlternativo: 'Texto alternativo cualquiera',
    });
    expect(res.status).toBe(404);
    expect((await db('productos').where({ idProducto: retablo }).first()).nombre).toBe('Retablo Ayacuchano');
  });
});

describe('RNF-06: auditoría inmutable de precio y stock', () => {
  test('cada cambio de precio o stock registra usuario, fecha, valor anterior y nuevo', async () => {
    const torito = await idProducto('Torito de Pucará');
    const p = (await request(app).get(`/api/productos/${torito}`)).body;
    await request(app).put(`/api/productor/productos/${torito}`).set(auth(tp)).send({
      nombre: p.nombre, descripcion: p.descripcion, idCategoria: p.categoria.idCategoria,
      precioMinorista: 48, precioMayorista: 32, cantidadMinimaMayorista: 12, stockActual: 60, textoAlternativo: p.textoAlternativo,
    });

    const filas = await db('auditoria_productos').where({ idProducto: torito, motivo: 'Edición por el productor' }).orderBy('campo');
    evidencia('CP-RNF06-01', { cambio: { precioMinorista: '45 → 48', stockActual: '50 → 60' }, filasAuditoria: filas });
    expect(filas.map((f) => [f.campo, f.valorAnterior, f.valorNuevo])).toEqual([
      ['precioMinorista', '45.00', '48.00'],
      ['stockActual', '50', '60'],
    ]);
    const artesano = await db('usuarios').where({ email: 'artesano@aynimarket.pe' }).first();
    expect(filas.every((f) => f.idUsuario === artesano.idUsuario && f.fecha)).toBe(true);
  });

  test('editar sin cambiar precio ni stock no genera registros', async () => {
    const torito = await idProducto('Torito de Pucará');
    const antes = await db('auditoria_productos').count({ n: '*' });
    const p = (await request(app).get(`/api/productos/${torito}`)).body;
    await request(app).put(`/api/productor/productos/${torito}`).set(auth(tp)).send({
      nombre: 'Torito de Pucará grande', descripcion: p.descripcion, idCategoria: p.categoria.idCategoria,
      precioMinorista: p.precioMinorista, precioMayorista: p.precioMayorista, cantidadMinimaMayorista: p.cantidadMinimaMayorista,
      stockActual: p.stockActual, textoAlternativo: p.textoAlternativo,
    });
    expect(await db('auditoria_productos').count({ n: '*' })).toEqual(antes);
  });

  test('la bitácora no puede modificarse ni borrarse (trigger)', async () => {
    const errores = [];
    for (const op of [() => db('auditoria_productos').update({ valorNuevo: '1' }), () => db('auditoria_productos').del()]) {
      try { await op(); } catch (e) { errores.push(e.message); }
    }
    evidencia('CP-RNF06-02', { intentos: ['UPDATE auditoria_productos', 'DELETE FROM auditoria_productos'], erroresDeLaBD: errores });
    await expect(db('auditoria_productos').update({ valorNuevo: '1' })).rejects.toThrow(/inmutable/);
    await expect(db('auditoria_productos').del()).rejects.toThrow(/inmutable/);
  });

  test('solo el administrador consulta la auditoría', async () => {
    const ta = await token('admin');
    const res = await request(app).get('/api/admin/auditoria?idProducto=1').set(auth(ta));
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body.every((f) => f.idProducto === 1)).toBe(true);
    expect(res.body[0]).toEqual(expect.objectContaining({ campo: expect.any(String), usuario: expect.any(String), fecha: expect.any(String) }));
    expect((await request(app).get('/api/admin/auditoria').set(auth(tp))).status).toBe(403);
  });
});

describe('RF-06: consulta y cambio de estado de órdenes', () => {
  let idOrden;

  beforeAll(async () => {
    const tc = await token('comprador');
    await request(app).post('/api/carrito/items').set(auth(tc)).send({ idProducto: await idProducto('Iglesia de techo de Pucará'), cantidad: 2 });
    const res = await request(app).post('/api/ordenes/checkout').set(auth(tc)).send(DATOS_ENTREGA);
    idOrden = res.body.ordenes[0].idOrden;
  });

  const cambiar = (estado, t = tp) => request(app).patch(`/api/productor/ordenes/${idOrden}/estado`).set(auth(t)).send({ estado });

  test('el productor ve la orden recibida con datos de entrega', async () => {
    const res = await request(app).get('/api/productor/ordenes').set(auth(tp));
    const orden = res.body.find((o) => o.idOrden === idOrden);
    expect(orden).toMatchObject({ estadoOrden: 'Pendiente', ciudadEntrega: 'Trujillo', siguientesEstados: ['Confirmado'] });
    expect(orden.comprador.nombres).toBe('Carmen Vega Torres');
  });

  test('no permite saltarse estados', async () => {
    const res = await cambiar('Despachado');
    evidencia('CP-RF06-01', { peticion: { metodo: 'PATCH', ruta: `/api/productor/ordenes/${idOrden}/estado`, cuerpo: { estado: 'Despachado' } }, estadoActual: 'Pendiente', respuesta: { status: res.status, body: res.body } });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('TRANSICION_INVALIDA');
  });

  test('recorre Pendiente → Confirmado → En Preparación → Despachado', async () => {
    for (const estado of ['Confirmado', 'En Preparación', 'Despachado']) {
      const res = await cambiar(estado);
      expect(res.status).toBe(200);
      expect(res.body.estadoOrden).toBe(estado);
    }
    expect((await cambiar('Confirmado')).status).toBe(409); // estado final
  });

  test('filtra órdenes por estado', async () => {
    const res = await request(app).get(`/api/productor/ordenes?estado=${encodeURIComponent('Despachado')}`).set(auth(tp));
    expect(res.body.every((o) => o.estadoOrden === 'Despachado')).toBe(true);
  });

  test('otro artesano no puede cambiar el estado (IDOR → 404)', async () => {
    const otro = await token('retablos');
    expect((await cambiar('Confirmado', otro)).status).toBe(404);
  });

  test('resumen de ventas y liquidaciones del productor', async () => {
    const res = await request(app).get('/api/productor/resumen').set(auth(tp));
    expect(res.body).toMatchObject({ totalOrdenes: 1, ventasBrutas: 76, comisiones: 6.08, liquidacionNeta: 69.92 });
    expect(res.body.porEstado).toEqual({ Despachado: 1 });
  });
});
