/**
 * Prueba de carga y concurrencia (RNF-02, Objetivo específico 4, sección 17.5).
 * 50 usuarios virtuales concurrentes consultan el catálogo y registran órdenes.
 * Umbral: P95 ≤ 2.5 s y menos de 1 % de errores (RNF-05).
 *
 * Ejecutar:  k6 run perf/k6-carga.js
 *            k6 run -e BASE_URL=https://aynimarket.miservidor.pe perf/k6-carga.js
 */
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://localhost:3000';
// RAPIDO=1 acorta la prueba (≈ 45 s) para la demostración en clase; sin él dura ≈ 1 min 45 s.
const RAPIDO = __ENV.RAPIDO === '1';
const tiempoCheckout = new Trend('tiempo_checkout', true);

export const options = {
  scenarios: {
    catalogo: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: RAPIDO
        ? [{ duration: '10s', target: 50 }, { duration: '30s', target: 50 }, { duration: '5s', target: 0 }]
        : [
          { duration: '30s', target: 50 },   // rampa
          { duration: '1m', target: 50 },    // carga sostenida: 50 VU concurrentes
          { duration: '15s', target: 0 },
        ],
      exec: 'navegarCatalogo',
    },
    compras: {
      executor: 'constant-vus',
      vus: 5,
      duration: RAPIDO ? '35s' : '1m30s',
      exec: 'comprar',
      startTime: RAPIDO ? '5s' : '10s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<2500'],
    'http_req_duration{grupo:catalogo}': ['p(95)<2500'],
    tiempo_checkout: ['p(95)<2500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

const BUSQUEDAS = ['', 'q=torito', 'region=Cusco', 'q=caf%C3%A9', 'precioMin=20&precioMax=60', 'idCategoria=2', 'pagina=2&tamanoPagina=6'];

export function setup() {
  // Cada VU de compra usa su propia cuenta para no competir por el mismo carrito.
  const cuentas = [];
  for (let i = 0; i < 5; i += 1) {
    const email = `k6-${Date.now()}-${i}@carga.pe`;
    const res = http.post(`${BASE}/api/auth/registro`, JSON.stringify({ rol: 'COMPRADOR', nombres: `Carga ${i}`, email, password: 'Carga12345' }), {
      headers: { 'Content-Type': 'application/json' },
    });
    cuentas.push(res.json('token'));
  }
  const catalogo = http.get(`${BASE}/api/productos?tamanoPagina=48`).json('productos');
  // Productos con mucho stock para que la prueba mida rendimiento y no agotamiento.
  const conStock = catalogo.filter((p) => p.stockActual >= 100).map((p) => p.idProducto);
  return { cuentas, conStock };
}

export function navegarCatalogo() {
  group('catalogo', () => {
    const qs = BUSQUEDAS[Math.floor(Math.random() * BUSQUEDAS.length)];
    const res = http.get(`${BASE}/api/productos?${qs}`, { tags: { grupo: 'catalogo' } });
    check(res, {
      'catálogo responde 200': (r) => r.status === 200,
      'catálogo devuelve lista': (r) => Array.isArray(r.json('productos')),
    });
    const id = res.json('productos.0.idProducto');
    if (id) {
      const det = http.get(`${BASE}/api/productos/${id}`, { tags: { grupo: 'catalogo' } });
      check(det, { 'detalle responde 200': (r) => r.status === 200 });
    }
  });
  sleep(Math.random() * 2 + 0.5);
}

export function comprar(datos) {
  const token = datos.cuentas[(__VU - 1) % datos.cuentas.length];
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const idProducto = datos.conStock[Math.floor(Math.random() * datos.conStock.length)];

  group('checkout', () => {
    const add = http.post(`${BASE}/api/carrito/items`, JSON.stringify({ idProducto, cantidad: 1 }), { headers, tags: { grupo: 'checkout' } });
    check(add, { 'agregar al carrito 201': (r) => r.status === 201 });

    const res = http.post(`${BASE}/api/ordenes/checkout`, JSON.stringify({
      direccionEntrega: 'Av. Prueba de Carga 123', ciudad: 'Trujillo', telefono: '949246591',
    }), { headers, tags: { grupo: 'checkout' } });
    tiempoCheckout.add(res.timings.duration);
    check(res, { 'checkout 201': (r) => r.status === 201 });
  });
  sleep(1);
}
