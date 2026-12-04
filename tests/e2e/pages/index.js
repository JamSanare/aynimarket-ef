'use strict';
/**
 * Page Object Model (sección 17.3). Los selectores usan roles y nombres accesibles
 * o atributos data-testid: no dependen de clases CSS, lo que reduce pruebas frágiles.
 */
const { expect } = require('@playwright/test');

class PaginaIngreso {
  constructor(page) { this.page = page; }

  async abrir() { await this.page.goto('/#/ingresar'); }

  async ingresar(email, password) {
    await this.abrir();
    await this.page.getByLabel('Correo electrónico').fill(email);
    await this.page.getByLabel('Contraseña').fill(password);
    await this.page.getByRole('button', { name: 'Ingresar' }).click();
    await expect(this.page.getByRole('button', { name: /^Salir/ })).toBeVisible();
  }
}

class PaginaCatalogo {
  constructor(page) { this.page = page; }

  async abrir() {
    await this.page.goto('/#/');
    await expect(this.page.getByTestId('rejilla-productos')).toBeVisible();
  }

  tarjeta(nombre) { return this.page.locator(`[data-testid="tarjeta-producto"][data-producto="${nombre}"]`); }

  async buscar(texto) {
    await this.page.getByRole('searchbox', { name: 'Buscar' }).fill(texto);
    await this.page.getByRole('button', { name: 'Aplicar filtros' }).click();
    await expect(this.page.getByRole('heading', { level: 2, name: 'Resultados de la búsqueda' })).toBeVisible();
  }

  async filtrarRegion(region) {
    await this.page.getByLabel('Región de origen').selectOption(region);
    await this.page.getByRole('button', { name: 'Aplicar filtros' }).click();
  }

  async agregarAlCarrito(nombre, cantidad = 1) {
    const t = this.tarjeta(nombre);
    const input = t.locator('input[type="number"]');
    await input.fill(String(cantidad));
    await t.getByRole('button', { name: `Agregar ${nombre} al carrito` }).click();
    await expect(this.page.getByRole('alert').filter({ hasText: 'Agregado al carrito' })).toBeVisible();
  }
}

class PaginaCarrito {
  constructor(page) { this.page = page; }

  async abrir() {
    await this.page.getByRole('link', { name: /^Carrito/ }).click();
    await expect(this.page.getByRole('heading', { level: 1, name: 'Tu carrito' })).toBeVisible();
  }

  linea(nombre) { return this.page.locator(`[data-testid="linea-carrito"][data-producto="${nombre}"]`); }

  async continuar() { await this.page.getByTestId('ir-checkout').click(); }
}

class PaginaCheckout {
  constructor(page) { this.page = page; }

  async confirmar({ direccion, ciudad, telefono }) {
    await expect(this.page.getByRole('heading', { level: 1, name: 'Confirmar compra' })).toBeVisible();
    await this.page.getByLabel('Dirección de entrega').fill(direccion);
    await this.page.getByLabel('Ciudad').fill(ciudad);
    await this.page.getByLabel('Celular de contacto').fill(telefono);
    await this.page.getByTestId('confirmar-compra').click();
  }
}

class PaginaConfirmacion {
  constructor(page) { this.page = page; }

  async esperar() {
    await expect(this.page.getByRole('heading', { level: 1, name: '¡Gracias por tu compra!' })).toBeVisible();
  }

  codigo() { return this.page.getByTestId('codigo-orden').first(); }
}

module.exports = { PaginaIngreso, PaginaCatalogo, PaginaCarrito, PaginaCheckout, PaginaConfirmacion };
