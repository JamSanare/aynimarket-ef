'use strict';
const jwt = require('jsonwebtoken');
const config = require('../config');
const { AppError, UnauthorizedError, ForbiddenError, ValidationError } = require('../domain/errors');

/** Exige un JWT válido y deja el usuario en req.user. */
function autenticar(req, _res, next) {
  const header = req.get('authorization') || '';
  const [tipo, token] = header.split(' ');
  if (tipo !== 'Bearer' || !token) return next(new UnauthorizedError());
  try {
    const payload = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });
    req.user = {
      idUsuario: payload.sub,
      rol: payload.rol,
      nombres: payload.nombres,
      idComprador: payload.idComprador || null,
      idProductor: payload.idProductor || null,
    };
    return next();
  } catch {
    return next(new UnauthorizedError('Sesión inválida o expirada'));
  }
}

/** Control de acceso por rol (A01: Broken Access Control). */
function requiereRol(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new UnauthorizedError());
    if (!roles.includes(req.user.rol)) return next(new ForbiddenError());
    return next();
  };
}

/** Valida req[origen] con un esquema zod y reemplaza el valor por el dato limpio. */
function validar(schema, origen = 'body') {
  return (req, _res, next) => {
    const r = schema.safeParse(req[origen]);
    if (!r.success) {
      const detalles = r.error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message }));
      return next(new ValidationError('Datos de entrada inválidos', detalles));
    }
    if (origen === 'query' || origen === 'params') {
      // En Express 5 req.query es un getter; guardamos el valor validado aparte.
      req.validated = { ...(req.validated || {}), [origen]: r.data };
    } else {
      req[origen] = r.data;
    }
    return next();
  };
}

function noEncontrado(req, _res, next) {
  next(new AppError(404, `Ruta no encontrada: ${req.method} ${req.path}`, 'NO_ENCONTRADO'));
}

function manejarErrores(err, req, res, _next) {
  if (err.code === 'LIMIT_FILE_SIZE') {
    err = new ValidationError('La imagen supera el tamaño máximo de 2 MB');
  } else if (err.type === 'entity.parse.failed') {
    err = new ValidationError('El cuerpo de la petición no es JSON válido');
  }

  if (err instanceof AppError) {
    const body = { error: { codigo: err.code, mensaje: err.message } };
    if (err.details) body.error.detalles = err.details;
    return res.status(err.status).json(body);
  }

  // Nunca exponer trazas ni SQL al cliente (A05: Security Misconfiguration).
  if (!config.isTest) console.error(err);
  return res.status(500).json({ error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado. Intente nuevamente.' } });
}

module.exports = { autenticar, requiereRol, validar, noEncontrado, manejarErrores };
