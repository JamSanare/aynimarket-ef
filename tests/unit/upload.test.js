'use strict';
const { detectarTipoImagen } = require('../../src/middleware/upload');

describe('validación de imágenes por bytes mágicos (RF-05)', () => {
  test('reconoce PNG', () => {
    expect(detectarTipoImagen(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]))).toBe('png');
  });
  test('reconoce JPG', () => {
    expect(detectarTipoImagen(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]))).toBe('jpg');
  });
  test.each([
    ['GIF', Buffer.from('GIF89a')],
    ['SVG con script', Buffer.from('<svg onload="alert(1)"></svg>')],
    ['PHP disfrazado de .jpg', Buffer.from('<?php system($_GET["c"]); ?>')],
    ['vacío', Buffer.alloc(0)],
  ])('rechaza %s', (_n, buf) => {
    expect(detectarTipoImagen(buf)).toBeNull();
  });
  test('rechaza valores que no son Buffer', () => {
    expect(detectarTipoImagen('no-buffer')).toBeNull();
  });
});
