'use strict';
// CP-18 (UI): un producto sin stock se ve como "Agotado" y no ofrece formulario de compra.
const { test, expect } = require('@playwright/test');
const { tokenDe } = require('./apoyo');

const PRODUCTO = 'Iglesia de techo de Pucará';
let original;

async function fijarStock(request, stock) {
  const token = await tokenDe(request, 'artesano@aynimarket.pe', 'Artesano123');
  const headers = { Authorization: `Bearer ${token}` };
  const lista = await (await request.get(`/api/productos?q=${encodeURIComponent(PRODUCTO)}`)).json();
  const id = lista.productos[0].idProducto;
  const p = await (await request.get(`/api/productos/${id}`)).json();
  original ??= p.stockActual;
  await request.put(`/api/productor/productos/${id}`, {
    headers,
    data: {
      nombre: p.nombre, descripcion: p.descripcion, idCategoria: p.categoria.idCategoria,
      precioMinorista: p.precioMinorista, precioMayorista: p.precioMayorista,
      cantidadMinimaMayorista: p.cantidadMinimaMayorista, stockActual: stock,
      textoAlternativo: p.textoAlternativo,
    },
  });
}

test.describe('CP-18 · producto sin stock', () => {
  test.beforeAll(async ({ request }) => { await fijarStock(request, 0); });
  // Restaura el stock para no alterar las pruebas que se ejecutan después.
  test.afterAll(async ({ request }) => { await fijarStock(request, original ?? 40); });

  test('muestra "Sin stock por ahora" y no ofrece agregar al carrito', async ({ page }) => {
    await page.goto(`/#/?q=${encodeURIComponent('Iglesia')}`);
    const tarjeta = page.getByRole('listitem').filter({ hasText: PRODUCTO });
    await expect(tarjeta).toContainText('Sin stock por ahora');
    await expect(tarjeta.getByRole('button', { name: /agregar/i })).toHaveCount(0);
  });
});
