/**
 * Prueba de estrés (Rúbrica T3, criterio 1 — pruebas no funcionales).
 * Objetivo: encontrar el punto de quiebre del catálogo subiendo la carga por encima
 * de los 50 VU de la prueba de carga (perf/k6-carga.js) hasta 200 VU, y comprobar
 * que el sistema degrada de forma controlada (sin errores de servidor masivos y con
 * recuperación al bajar la carga).
 *
 * Esta prueba NO forma parte de los resultados de la T3 hasta que se ejecute:
 * el archivo reports/k6-estres-resumen.json debe generarse con el comando de abajo.
 *
 * Ejecutar:  k6 run --summary-export=reports/k6-estres-resumen.json perf/k6-estres.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://localhost:3000';

export const options = {
  stages: [
    { duration: '30s', target: 50 },   // carga normal (referencia)
    { duration: '1m', target: 100 },   // carga alta
    { duration: '1m', target: 200 },   // estrés: 4 veces la carga nominal
    { duration: '30s', target: 0 },    // recuperación
  ],
  // Umbrales de estrés: son más laxos que la carga normal, pero exigen no caer.
  thresholds: {
    http_req_failed: ['rate<0.05'],          // menos de 5 % de errores bajo estrés
    http_req_duration: ['p(95)<5000'],       // P95 acotado aunque degrade
  },
};

export default function () {
  const res = http.get(`${BASE}/api/productos`);
  check(res, {
    'estado 200': (r) => r.status === 200,
    'sin error de servidor (5xx)': (r) => r.status < 500,
  });
  sleep(0.5);
}
