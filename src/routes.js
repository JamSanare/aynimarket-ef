'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const v = require('./validation');
const { autenticar, requiereRol, validar } = require('./middleware');
const { recibirImagen, guardarImagen } = require('./middleware/upload');
const auth = require('./services/authService');
const catalogo = require('./services/catalogService');
const carrito = require('./services/cartService');
const ordenes = require('./services/orderService');
const productos = require('./services/productService');
const auditoria = require('./services/auditService');
const { ESTADOS } = require('./domain/orderStatus');
const { REGLAS } = require('./domain/pricing');

const router = express.Router();
const id = (req) => req.validated.params.id;

// Frena ataques de fuerza bruta en autenticación (OWASP A07).
const limiteAuth = config.rateLimit.enabled
  ? rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Demasiados intentos. Espere 15 minutos.' } } })
  : (_req, _res, next) => next();

/* ---------- Sistema ---------- */
router.get('/salud', (_req, res) => res.json({ estado: 'ok', servicio: 'AyniMarket API' }));
router.get('/reglas', (_req, res) => res.json({ ...REGLAS, estados: Object.values(ESTADOS), regiones: v.REGIONES }));

/* ---------- Autenticación (RF-01) ---------- */
router.post('/auth/registro', limiteAuth, validar(v.registro), async (req, res) => {
  res.status(201).json(await auth.registrar(req.body));
});
router.post('/auth/login', limiteAuth, validar(v.login), async (req, res) => {
  res.json(await auth.iniciarSesion(req.body));
});
router.get('/auth/perfil', autenticar, async (req, res) => {
  res.json(await auth.perfil(req.user.idUsuario));
});

/* ---------- Catálogo público (RF-02) ---------- */
router.get('/productos', validar(v.filtrosCatalogo, 'query'), async (req, res) => {
  res.json(await catalogo.listar(req.validated.query));
});
router.get('/productos/:id', validar(v.idParam, 'params'), async (req, res) => {
  res.json(await catalogo.obtener(id(req)));
});
router.get('/categorias', async (_req, res) => res.json(await catalogo.categorias()));
router.get('/regiones', async (_req, res) => res.json(await catalogo.regiones()));

/* ---------- Carrito (RF-03) ---------- */
const comprador = [autenticar, requiereRol('COMPRADOR')];
router.get('/carrito', comprador, async (req, res) => res.json(await carrito.obtener(req.user.idComprador)));
router.post('/carrito/items', comprador, validar(v.itemCarrito), async (req, res) => {
  res.status(201).json(await carrito.agregar(req.user.idComprador, req.body));
});
router.put('/carrito/items/:id', comprador, validar(v.idParam, 'params'), validar(v.cantidadCarrito), async (req, res) => {
  res.json(await carrito.actualizar(req.user.idComprador, id(req), req.body.cantidad));
});
router.delete('/carrito/items/:id', comprador, validar(v.idParam, 'params'), async (req, res) => {
  res.json(await carrito.eliminar(req.user.idComprador, id(req)));
});
router.delete('/carrito', comprador, async (req, res) => res.json(await carrito.vaciar(req.user.idComprador)));

/* ---------- Órdenes del comprador (RF-04) ---------- */
router.post('/ordenes/checkout', comprador, validar(v.checkout), async (req, res) => {
  res.status(201).json({ ordenes: await ordenes.checkout(req.user, req.body) });
});
router.get('/ordenes', comprador, async (req, res) => res.json(await ordenes.listarComprador(req.user.idComprador)));
router.get('/ordenes/:codigo', comprador, async (req, res) => {
  res.json(await ordenes.obtenerPorCodigo(req.user, String(req.params.codigo).slice(0, 30)));
});

/* ---------- Panel del productor (RF-05, RF-06) ---------- */
const productor = [autenticar, requiereRol('PRODUCTOR')];
router.get('/productor/productos', productor, async (req, res) => res.json(await productos.listarPropios(req.user.idProductor)));
router.post('/productor/productos', productor, recibirImagen, validar(v.producto), async (req, res) => {
  const imagenUrl = guardarImagen(req.file);
  res.status(201).json(await productos.crear(req.user, req.body, imagenUrl));
});
router.put('/productor/productos/:id', productor, recibirImagen, validar(v.idParam, 'params'), validar(v.producto), async (req, res) => {
  const imagenUrl = guardarImagen(req.file);
  res.json(await productos.actualizar(req.user, id(req), req.body, imagenUrl));
});
router.get('/productor/ordenes', productor, async (req, res) => {
  const estado = Object.values(ESTADOS).includes(req.query.estado) ? req.query.estado : undefined;
  res.json(await ordenes.listarProductor(req.user.idProductor, { estado }));
});
router.patch('/productor/ordenes/:id/estado', productor, validar(v.idParam, 'params'), validar(v.cambioEstado), async (req, res) => {
  res.json(await ordenes.cambiarEstado(req.user.idProductor, id(req), req.body.estado));
});
router.put('/productor/perfil', productor, validar(v.perfilProductor), async (req, res) => {
  res.json(await auth.actualizarPerfilProductor(req.user.idUsuario, req.user.idProductor, req.body));
});
router.get('/productor/resumen', productor, async (req, res) => res.json(await ordenes.resumenProductor(req.user.idProductor)));

/* ---------- Administración (RNF-06) ---------- */
router.get('/admin/auditoria', autenticar, requiereRol('ADMIN'), async (req, res) => {
  const idProducto = Number.parseInt(req.query.idProducto, 10);
  res.json(await auditoria.listar({ idProducto: Number.isInteger(idProducto) && idProducto > 0 ? idProducto : undefined }));
});

module.exports = router;
