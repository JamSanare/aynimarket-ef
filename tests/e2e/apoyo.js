'use strict';
// Preparación de datos vía API para que cada prueba E2E sea independiente de las demás.

async function tokenDe(request, email, password) {
  const res = await request.post('/api/auth/login', { data: { email, password } });
  return (await res.json()).token;
}

async function vaciarCarrito(request, email = 'comprador@aynimarket.pe', password = 'Comprador123') {
  const token = await tokenDe(request, email, password);
  await request.delete('/api/carrito', { headers: { Authorization: `Bearer ${token}` } });
}

/** Crea un pedido real para el artesano de Pucará y devuelve su código. */
async function crearPedido(request, nombreProducto, cantidad) {
  const token = await tokenDe(request, 'comprador@aynimarket.pe', 'Comprador123');
  const headers = { Authorization: `Bearer ${token}` };
  await request.delete('/api/carrito', { headers });
  const { productos } = await (await request.get(`/api/productos?q=${encodeURIComponent(nombreProducto)}`)).json();
  await request.post('/api/carrito/items', { headers, data: { idProducto: productos[0].idProducto, cantidad } });
  const res = await request.post('/api/ordenes/checkout', {
    headers, data: { direccionEntrega: 'Av. España 1450', ciudad: 'Trujillo', telefono: '949246591' },
  });
  return (await res.json()).ordenes[0].codigoOrden;
}

module.exports = { tokenDe, vaciarCarrito, crearPedido };
