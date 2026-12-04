'use strict';
/** RF-02: catálogo con filtros + RNF-03: resistencia a inyección SQL. */
const { app, db, request, prepararBD, evidencia, resp } = require('./helpers');

beforeAll(prepararBD);
afterAll(() => db.destroy());

const listar = (qs = '') => request(app).get(`/api/productos${qs}`);

describe('GET /api/productos', () => {
  test('lista solo productos activos, paginados y ordenados por nombre', async () => {
    const res = await listar();
    expect(res.status).toBe(200);
    expect(res.body.productos).toHaveLength(12);
    expect(res.body.paginacion).toMatchObject({ pagina: 1, total: 12, totalPaginas: 1 });
    const nombres = res.body.productos.map((p) => p.nombre);
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, 'es')));
  });

  test('búsqueda por texto en nombre o descripción', async () => {
    const res = await listar('?q=torito');
    expect(res.body.productos.map((p) => p.nombre)).toEqual(['Torito de Pucará']);
    const porDescripcion = await listar('?q=cochinilla');
    expect(porDescripcion.body.productos.map((p) => p.nombre)).toEqual(['Chalina de alpaca bebé']);
  });

  test('filtra por región de origen', async () => {
    const res = await listar(`?region=${encodeURIComponent('Ayacucho')}`);
    expect(res.body.productos.every((p) => p.productor.region === 'Ayacucho')).toBe(true);
    expect(res.body.productos).toHaveLength(2);
  });

  test('filtra por categoría', async () => {
    const cat = await db('categorias').where({ nombreCategoria: 'Textiles' }).first();
    const res = await listar(`?idCategoria=${cat.idCategoria}`);
    expect(res.body.productos.map((p) => p.categoria.nombre)).toEqual(['Textiles', 'Textiles']);
  });

  test('filtra por rango de precios (incluye los extremos)', async () => {
    const res = await listar('?precioMin=35&precioMax=45');
    const precios = res.body.productos.map((p) => p.precioMinorista);
    expect(precios.length).toBeGreaterThan(0);
    expect(precios.every((p) => p >= 35 && p <= 45)).toBe(true);
    expect(precios).toEqual(expect.arrayContaining([35, 45]));
  });

  test('combina filtros', async () => {
    const res = await listar(`?region=Puno&precioMax=40`);
    expect(res.body.productos.map((p) => p.nombre)).toEqual(['Iglesia de techo de Pucará']);
  });

  test('pagina resultados', async () => {
    const res = await listar('?tamanoPagina=5&pagina=3');
    expect(res.body.productos).toHaveLength(2);
    expect(res.body.paginacion.totalPaginas).toBe(3);
  });

  test('rechaza rango de precios invertido', async () => {
    expect((await listar('?precioMin=100&precioMax=10')).status).toBe(400);
  });

  test('no muestra productos desactivados', async () => {
    await db('productos').where({ nombre: 'Kiwicha reventada 250 g' }).update({ activo: false });
    const res = await listar('?q=kiwicha');
    expect(res.body.productos).toHaveLength(0);
    await db('productos').where({ nombre: 'Kiwicha reventada 250 g' }).update({ activo: true });
  });

  test('GET /api/productos/:id devuelve el detalle con texto alternativo (HU-04)', async () => {
    const res = await request(app).get('/api/productos/3');
    expect(res.status).toBe(200);
    expect(res.body.nombre).toBe('Retablo Ayacuchano');
    expect(res.body.textoAlternativo.length).toBeGreaterThan(30);
  });

  test('producto inexistente → 404; id no numérico → 400', async () => {
    expect((await request(app).get('/api/productos/9999')).status).toBe(404);
    expect((await request(app).get('/api/productos/abc')).status).toBe(400);
  });

  test('categorías y regiones para los filtros', async () => {
    const cats = await request(app).get('/api/categorias');
    const regs = await request(app).get('/api/regiones');
    expect(cats.body.length).toBe(7);
    expect(regs.body).toEqual(expect.arrayContaining(['Puno', 'Ayacucho', 'Cusco']));
  });
});

describe('seguridad del catálogo (RNF-03 / OWASP A03)', () => {
  test.each([
    "' OR '1'='1",
    "'; DROP TABLE productos; --",
    '%',
    '_',
    '[a',
    '\\',
  ])('el término %p se trata como texto literal', async (q) => {
    const res = await listar(`?q=${encodeURIComponent(q)}`);
    if (q.includes('DROP')) evidencia('CP-RNF03-01', { peticion: `GET /api/productos?q=${q}`, respuesta: resp(res), productosEnBDDespues: Number((await db('productos').count({ n: '*' }))[0].n) });
    expect(res.status).toBe(200);
    expect(res.body.productos).toHaveLength(0);
    const [{ n }] = await db('productos').count({ n: '*' });
    expect(Number(n)).toBe(12); // la tabla sigue intacta
  });

  test('parámetros con estructura de objeto son rechazados', async () => {
    const res = await listar('?region[$ne]=x');
    expect(res.status).toBe(400);
  });

  test('responde con cabeceras de seguridad (helmet + CSP)', async () => {
    const res = await listar();
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('errores no exponen detalles internos', async () => {
    const res = await request(app).post('/api/auth/login').set('content-type', 'application/json').send('{malformado');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/at |stack|sqlite|SELECT/i);
  });

  test('ruta inexistente de la API → 404 JSON', async () => {
    const res = await request(app).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.codigo).toBe('NO_ENCONTRADO');
  });
});
