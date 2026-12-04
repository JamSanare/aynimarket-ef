'use strict';
/**
 * Medición rápida de rendimiento sin instalar k6 (RNF-02): lanza 50 clientes concurrentes
 * contra el catálogo durante N segundos y reporta P50/P95/P99 y tasa de error.
 * Uso: node scripts/medir-rendimiento.js [baseUrl] [segundos]
 */
const BASE = process.argv[2] || 'http://localhost:3000';
const SEGUNDOS = Number(process.argv[3] || 20);
const CONCURRENCIA = 50;
const RUTAS = ['/api/productos', '/api/productos?q=torito', '/api/productos?region=Cusco', '/api/productos?precioMin=20&precioMax=60', '/api/productos/3'];

(async () => {
  const tiempos = [];
  let errores = 0;
  const fin = Date.now() + SEGUNDOS * 1000;

  async function cliente() {
    while (Date.now() < fin) {
      const ruta = RUTAS[Math.floor(Math.random() * RUTAS.length)];
      const t0 = performance.now();
      try {
        const r = await fetch(BASE + ruta);
        await r.arrayBuffer();
        if (!r.ok) errores += 1;
      } catch {
        errores += 1;
      }
      tiempos.push(performance.now() - t0);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCIA }, cliente));
  tiempos.sort((a, b) => a - b);
  const p = (q) => tiempos[Math.min(tiempos.length - 1, Math.floor(q * tiempos.length))].toFixed(1);
  const tasaError = (errores / tiempos.length) * 100;

  console.log(`Peticiones: ${tiempos.length} en ${SEGUNDOS}s (${(tiempos.length / SEGUNDOS).toFixed(0)} req/s) con ${CONCURRENCIA} clientes`);
  console.log(`P50 ${p(0.5)} ms · P95 ${p(0.95)} ms · P99 ${p(0.99)} ms · error ${tasaError.toFixed(2)} %`);
  const ok = Number(p(0.95)) <= 2500 && tasaError < 1;
  console.log(ok ? 'RNF-02 CUMPLE (P95 ≤ 2500 ms, errores < 1 %)' : 'RNF-02 NO CUMPLE');
  process.exitCode = ok ? 0 : 1;
})();
