'use strict';
/**
 * Auditoría automática WCAG 2.1 AA con axe-core (Objetivo específico 2, HU-04, sección 17.4).
 * Meta: cero violaciones críticas o graves. Se audita también en móvil (proyecto "movil").
 */
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const { PaginaIngreso, PaginaCatalogo } = require('./pages');
const { vaciarCarrito } = require('./apoyo');

const ETIQUETAS_WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function auditar(page, nombre) {
  const resultado = await new AxeBuilder({ page }).withTags(ETIQUETAS_WCAG).analyze();
  const resumen = resultado.violations.map((v) => `${v.impact} · ${v.id}: ${v.help} (${v.nodes.length})`);
  test.info().annotations.push({ type: `axe ${nombre}`, description: resumen.join('\n') || 'sin violaciones' });
  expect(resumen, `Violaciones WCAG en ${nombre}`).toEqual([]);
}

test.describe('WCAG 2.1 AA – auditoría axe', () => {
  test('catálogo', async ({ page }) => {
    await new PaginaCatalogo(page).abrir();
    await auditar(page, 'catálogo');
  });

  test('catálogo filtrado sin resultados', async ({ page }) => {
    await page.goto('/#/?q=zzzz');
    await expect(page.getByText('No encontramos productos')).toBeVisible();
    await auditar(page, 'catálogo vacío');
  });

  test('ingreso con errores de validación', async ({ page }) => {
    await page.goto('/#/ingresar');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await expect(page.locator('[data-resumen-error]')).toBeVisible();
    await auditar(page, 'ingreso con errores');
  });

  test('registro', async ({ page }) => {
    await page.goto('/#/registro');
    await page.getByLabel('Soy artesano o productor').check();
    await auditar(page, 'registro');
  });

  test('carrito y checkout', async ({ page, request }) => {
    await vaciarCarrito(request);
    await new PaginaIngreso(page).ingresar('comprador@aynimarket.pe', 'Comprador123');
    const catalogo = new PaginaCatalogo(page);
    await catalogo.abrir();
    await catalogo.agregarAlCarrito('Chalina de alpaca bebé', 10);
    await page.goto('/#/carrito');
    await expect(page.getByTestId('linea-carrito')).toHaveCount(1);
    await auditar(page, 'carrito');
    await page.goto('/#/checkout');
    await expect(page.getByTestId('form-checkout')).toBeVisible();
    await auditar(page, 'checkout');
  });

  test('panel del artesano y formulario de producto', async ({ page }) => {
    await new PaginaIngreso(page).ingresar('retablos@aynimarket.pe', 'Artesano123');
    await page.goto('/#/panel/productos');
    await expect(page.getByRole('heading', { level: 2, name: 'Mis productos' })).toBeVisible();
    await auditar(page, 'panel productos');
    await page.goto('/#/panel/producto/nuevo');
    await expect(page.getByTestId('form-producto')).toBeVisible();
    await auditar(page, 'formulario de producto');
  });
});

test.describe('HU-04: navegación por teclado y lector de pantalla', () => {
  test('el enlace "Saltar al contenido" es el primer elemento enfocable', async ({ page }) => {
    await new PaginaCatalogo(page).abrir();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Saltar al contenido principal' })).toBeFocused();
  });

  test('la tarjeta "Retablo Ayacuchano" es enfocable y expone nombre y descripción accesibles', async ({ page }) => {
    const catalogo = new PaginaCatalogo(page);
    await catalogo.abrir();
    const tarjeta = catalogo.tarjeta('Retablo Ayacuchano');
    await tarjeta.focus();
    await expect(tarjeta).toBeFocused();
    await expect(tarjeta).toHaveAttribute('aria-label', /Retablo Ayacuchano, S\/\s*120\.00 por unidad.*región Ayacucho/);
    await expect(tarjeta).toHaveAccessibleDescription(/retablo ayacuchano de madera con puertas abiertas/i);
  });

  test('se puede comprar usando solo el teclado', async ({ page, request }) => {
    await vaciarCarrito(request);
    await new PaginaIngreso(page).ingresar('comprador@aynimarket.pe', 'Comprador123');
    const catalogo = new PaginaCatalogo(page);
    await catalogo.abrir();
    const tarjeta = catalogo.tarjeta('Miel de abeja multifloral 1 kg');
    await tarjeta.focus();
    await page.keyboard.press('Tab');                 // campo cantidad
    await expect(tarjeta.getByLabel('Cantidad')).toBeFocused();
    await page.keyboard.press('ArrowUp');             // 1 → 2
    await page.keyboard.press('Tab');                 // botón agregar
    await expect(tarjeta.getByRole('button', { name: /Agregar Miel/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'Agregado al carrito: 2' })).toBeVisible();
  });

  test('al navegar, el foco se mueve al encabezado de la nueva página', async ({ page }) => {
    await new PaginaCatalogo(page).abrir();
    await page.getByRole('link', { name: 'Ingresar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ingresar' })).toBeFocused();
    await expect(page).toHaveTitle('Ingresar – AyniMarket');
  });

  test('los errores del formulario se anuncian y se asocian al campo', async ({ page }) => {
    await page.goto('/#/registro');
    await page.getByLabel('Nombres y apellidos').fill('Ana');
    await page.getByLabel('Correo electrónico').fill('ana@correo.pe');
    await page.getByLabel('Contraseña').fill('corta');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    const password = page.getByLabel('Contraseña');
    await expect(password).toHaveAttribute('aria-invalid', 'true');
    await expect(password).toBeFocused();
    await expect(password).toHaveAccessibleDescription(/8 caracteres/);
  });

  test('todas las imágenes tienen atributo alt', async ({ page }) => {
    await new PaginaCatalogo(page).abrir();
    const sinAlt = await page.locator('img:not([alt])').count();
    expect(sinAlt).toBe(0);
  });
});
