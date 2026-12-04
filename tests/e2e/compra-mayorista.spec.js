'use strict';
/**
 * Script automatizado clave (sección 17.3): el cliente compra 12 Toritos de Pucará y
 * comprueba en la confirmación el precio mayorista y el código de orden generado.
 */
const { test, expect } = require('@playwright/test');
const { PaginaIngreso, PaginaCatalogo, PaginaCarrito, PaginaCheckout, PaginaConfirmacion } = require('./pages');
const { vaciarCarrito, crearPedido } = require('./apoyo');

test.describe('Flujo crítico de compra (HU-01 + HU-02 + RF-04)', () => {
  test.beforeEach(async ({ request }) => { await vaciarCarrito(request); });

  test('comprar 12 Toritos de Pucará aplica precio mayorista y genera la orden', async ({ page }, testInfo) => {
    const ingreso = new PaginaIngreso(page);
    const catalogo = new PaginaCatalogo(page);
    const carrito = new PaginaCarrito(page);
    const checkout = new PaginaCheckout(page);
    const confirmacion = new PaginaConfirmacion(page);
    // Cada paso adjunta una captura como evidencia en el reporte HTML de Playwright.

    await test.step('1. Iniciar sesión como comprador', async () => {
      await ingreso.ingresar('comprador@aynimarket.pe', 'Comprador123');
    });

    await test.step('2. Buscar "Torito" y agregar 12 unidades', async () => {
      await catalogo.abrir();
      await catalogo.buscar('Torito');
      await expect(catalogo.tarjeta('Torito de Pucará')).toBeVisible();
      await catalogo.agregarAlCarrito('Torito de Pucará', 12);
      await expect(page.getByTestId('contador-carrito')).toHaveText('12');
      await testInfo.attach('paso-2-catalogo', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('3. Verificar precio mayorista S/ 32.00 en el carrito', async () => {
      await carrito.abrir();
      const linea = carrito.linea('Torito de Pucará');
      await expect(linea.getByTestId('precio-unitario')).toHaveText(/S\/\s*32\.00/);
      await expect(linea.getByTestId('etiqueta-mayorista')).toHaveText('Precio Mayorista Aplicado');
      await expect(linea.getByTestId('subtotal-linea')).toHaveText(/S\/\s*384\.00/);
      await expect(page.getByTestId('total-carrito')).toHaveText(/S\/\s*404\.00/); // 384 + envío mayorista 20
      await testInfo.attach('paso-3-carrito', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    });

    await test.step('4. Confirmar la compra con datos de entrega', async () => {
      await carrito.continuar();
      await checkout.confirmar({ direccion: 'Av. Larco 1020, Urb. San Andrés', ciudad: 'Trujillo', telefono: '949246591' });
    });

    await test.step('5. Verificar orden generada, precio congelado y carrito vacío', async () => {
      await confirmacion.esperar();
      await expect(confirmacion.codigo()).toHaveText(/^AYN-\d{8}-[0-9A-F]{6}$/);
      await expect(page.getByTestId('precio-historico').first()).toHaveText(/S\/\s*32\.00/);
      await expect(page.getByTestId('estado-orden').first()).toHaveText('Pendiente');
      await expect(page.getByTestId('contador-carrito')).toHaveText('0');
      await testInfo.attach('paso-5-confirmacion', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    });
  });

  test('11 unidades mantienen el precio minorista (HU-01 Esc. 02)', async ({ page }) => {
    await new PaginaIngreso(page).ingresar('comprador@aynimarket.pe', 'Comprador123');
    const catalogo = new PaginaCatalogo(page);
    await catalogo.abrir();
    await catalogo.agregarAlCarrito('Iglesia de techo de Pucará', 11);
    const carrito = new PaginaCarrito(page);
    await carrito.abrir();
    const linea = carrito.linea('Iglesia de techo de Pucará');
    await expect(linea.getByTestId('precio-unitario')).toHaveText(/S\/\s*38\.00/);
    await expect(linea.getByTestId('etiqueta-mayorista')).toHaveCount(0);
    await expect(linea).toContainText('Agrega 1 más para pagar');
    await linea.getByRole('button', { name: /Quitar/ }).click();
    await expect(page.getByText('Tu carrito está vacío.')).toBeVisible();
  });

  test('no permite agregar más unidades que el stock (RF-03)', async ({ page }) => {
    await new PaginaIngreso(page).ingresar('comprador@aynimarket.pe', 'Comprador123');
    const catalogo = new PaginaCatalogo(page);
    await catalogo.abrir();
    const t = catalogo.tarjeta('Retablo Ayacuchano');
    await t.getByLabel('Cantidad').fill('6');
    await t.getByRole('button', { name: 'Agregar Retablo Ayacuchano al carrito' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Stock insuficiente' })).toBeVisible();
  });

  test('el artesano ve el pedido y avanza su estado (RF-06)', async ({ page, request }) => {
    const codigo = await crearPedido(request, 'Iglesia de techo', 2);
    await new PaginaIngreso(page).ingresar('artesano@aynimarket.pe', 'Artesano123');
    await expect(page.getByRole('heading', { level: 1, name: /Hola, Rosa/ })).toBeVisible();
    const orden = page.getByTestId('orden-recibida').filter({ hasText: codigo });
    await expect(orden.getByTestId('estado-orden')).toHaveText('Pendiente');
    await orden.getByRole('button', { name: 'Marcar como "Confirmado"' }).click();
    await expect(orden.getByTestId('estado-orden')).toHaveText('Confirmado');
    await expect(orden.getByRole('button', { name: 'Marcar como "En Preparación"' })).toBeVisible();
  });

  test('el filtro por región muestra solo productos de esa región (RF-02)', async ({ page }) => {
    const catalogo = new PaginaCatalogo(page);
    await catalogo.abrir();
    await catalogo.filtrarRegion('Ayacucho');
    await expect(page.getByTestId('total-resultados')).toHaveText('2 productos encontrados');
    await expect(page.getByTestId('tarjeta-producto')).toHaveCount(2);
  });

  test('un visitante sin sesión es enviado a ingresar al agregar al carrito', async ({ page }) => {
    const catalogo = new PaginaCatalogo(page);
    await catalogo.abrir();
    await catalogo.tarjeta('Torito de Pucará').getByRole('button', { name: /Agregar/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ingresar' })).toBeVisible();
  });
});
