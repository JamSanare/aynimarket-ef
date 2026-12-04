'use strict';

class AppError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

class ValidationError extends AppError {
  constructor(message, details) { super(400, message, 'VALIDACION', details); }
}
class UnauthorizedError extends AppError {
  constructor(message = 'Autenticación requerida') { super(401, message, 'NO_AUTENTICADO'); }
}
class ForbiddenError extends AppError {
  constructor(message = 'No tiene permisos para esta acción') { super(403, message, 'PROHIBIDO'); }
}
class NotFoundError extends AppError {
  constructor(message = 'Recurso no encontrado') { super(404, message, 'NO_ENCONTRADO'); }
}
class ConflictError extends AppError {
  constructor(message, code = 'CONFLICTO') { super(409, message, code); }
}

module.exports = { AppError, ValidationError, UnauthorizedError, ForbiddenError, NotFoundError, ConflictError };
