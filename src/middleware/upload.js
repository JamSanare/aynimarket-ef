'use strict';
/**
 * Carga de imágenes de producto (RF-05): solo JPG/PNG de hasta 2 MB.
 * No se confía en la extensión ni en el Content-Type: se verifican los bytes mágicos.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const config = require('../config');
const { ValidationError } = require('../domain/errors');

const FIRMAS = [
  { ext: 'png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { ext: 'jpg', bytes: [0xff, 0xd8, 0xff] },
];

/** Devuelve 'png' | 'jpg' según la firma binaria, o null si no es una imagen permitida. */
function detectarTipoImagen(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  const firma = FIRMAS.find((f) => buffer.length >= f.bytes.length && f.bytes.every((b, i) => buffer[i] === b));
  return firma ? firma.ext : null;
}

const recibirImagen = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxImageBytes, files: 1 },
}).single('imagen');

/** Guarda la imagen validada y devuelve su URL pública, o null si no se envió. */
function guardarImagen(file) {
  if (!file) return null;
  const ext = detectarTipoImagen(file.buffer);
  if (!ext) throw new ValidationError('Formato de imagen no permitido. Use JPG o PNG.');
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  const nombre = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(config.uploadsDir, nombre), file.buffer);
  return `/uploads/${nombre}`;
}

module.exports = { recibirImagen, guardarImagen, detectarTipoImagen };
