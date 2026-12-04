'use strict';
/** Contrato de errores de la API: código HTTP, código interno y mensaje por defecto. */
const { AppError, ValidationError, UnauthorizedError, ForbiddenError, NotFoundError, ConflictError } = require('../../src/domain/errors');

describe('jerarquía de errores de la API', () => {
  test.each([
    [new ValidationError('dato malo', [{ campo: 'x' }]), 400, 'VALIDACION', 'dato malo'],
    [new UnauthorizedError(), 401, 'NO_AUTENTICADO', 'Autenticación requerida'],
    [new ForbiddenError(), 403, 'PROHIBIDO', 'No tiene permisos para esta acción'],
    [new NotFoundError(), 404, 'NO_ENCONTRADO', 'Recurso no encontrado'],
    [new ConflictError('choque'), 409, 'CONFLICTO', 'choque'],
  ])('%s → HTTP %i, código %s', (error, status, codigo, mensaje) => {
    expect(error).toBeInstanceOf(AppError);
    expect(error.status).toBe(status);
    expect(error.code).toBe(codigo);
    expect(error.message).toBe(mensaje);
  });

  test('los errores de validación conservan el detalle por campo', () => {
    expect(new ValidationError('x', [{ campo: 'email' }]).details).toEqual([{ campo: 'email' }]);
  });

  test('ConflictError acepta un código específico', () => {
    expect(new ConflictError('sin stock', 'STOCK_INSUFICIENTE').code).toBe('STOCK_INSUFICIENTE');
  });

  test('los mensajes por defecto pueden reemplazarse', () => {
    expect(new NotFoundError('Producto no encontrado').message).toBe('Producto no encontrado');
  });
});
