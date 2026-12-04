'use strict';
/**
 * Auditoría Lighthouse de accesibilidad (RNF-01, meta ≥ 90) sobre varias páginas.
 * Levanta su propio servidor de pruebas salvo que se indique BASE_URL.
 * Uso: npm run test:lighthouse
 * Resultado: reports/lighthouse/<pagina>.html y reports/lighthouse/resumen.json
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const UMBRAL = 90;
const PUERTO = Number(process.env.LH_PORT || 3400);
const BASE = process.env.BASE_URL || `http://localhost:${PUERTO}`;
const SALIDA = path.join(__dirname, '..', 'reports', 'lighthouse');
const PAGINAS = [
  { nombre: 'catalogo', ruta: '/#/' },
  { nombre: 'ingresar', ruta: '/#/ingresar' },
  { nombre: 'registro', ruta: '/#/registro' },
];

function rutaChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  try {
    return require('@playwright/test').chromium.executablePath();
  } catch {
    return undefined; // chrome-launcher buscará Chrome instalado
  }
}

async function esperarServidor(url, intentos = 60) {
  for (let i = 0; i < intentos; i += 1) {
    try {
      const r = await fetch(`${url}/api/salud`);
      if (r.ok) return;
    } catch { /* aún no arranca */ }
    await new Promise((res) => setTimeout(res, 500));
  }
  throw new Error(`El servidor no respondió en ${url}`);
}

(async () => {
  let servidor;
  if (!process.env.BASE_URL) {
    servidor = spawn(process.execPath, [path.join(__dirname, 'e2e-server.js')], {
      env: { ...process.env, PORT: String(PUERTO), RATE_LIMIT: 'off' }, stdio: 'ignore',
    });
  }
  const { default: lighthouse } = await import('lighthouse');
  const chromeLauncher = await import('chrome-launcher');
  let chrome;
  try {
    await esperarServidor(BASE);
    chrome = await chromeLauncher.launch({ chromePath: rutaChrome(), chromeFlags: ['--headless=new', '--no-sandbox'] });
    fs.mkdirSync(SALIDA, { recursive: true });
    const resumen = [];
    for (const p of PAGINAS) {
      const r = await lighthouse(`${BASE}${p.ruta}`, {
        port: chrome.port, output: ['html', 'json'], onlyCategories: ['accessibility', 'best-practices', 'seo'], locale: 'es', logLevel: 'error',
      });
      fs.writeFileSync(path.join(SALIDA, `${p.nombre}.html`), r.report[0]);
      const cat = r.lhr.categories;
      const fila = {
        pagina: p.nombre,
        accesibilidad: Math.round(cat.accessibility.score * 100),
        buenasPracticas: Math.round(cat['best-practices'].score * 100),
        seo: Math.round(cat.seo.score * 100),
        auditoriasFallidas: Object.values(r.lhr.audits)
          .filter((a) => a.score !== null && a.score < 1 && cat.accessibility.auditRefs.some((ref) => ref.id === a.id))
          .map((a) => a.id),
      };
      resumen.push(fila);
      console.log(`${p.nombre.padEnd(10)} accesibilidad ${fila.accesibilidad} · buenas prácticas ${fila.buenasPracticas} · SEO ${fila.seo}`);
    }
    const cumple = resumen.every((f) => f.accesibilidad >= UMBRAL);
    fs.writeFileSync(path.join(SALIDA, 'resumen.json'), JSON.stringify({ umbral: UMBRAL, cumple, fecha: new Date().toISOString(), paginas: resumen }, null, 2));
    console.log(cumple ? `RNF-01 CUMPLE: accesibilidad ≥ ${UMBRAL} en todas las páginas` : `RNF-01 NO CUMPLE (umbral ${UMBRAL})`);
    process.exitCode = cumple ? 0 : 1;
  } catch (err) {
    console.error('No se pudo ejecutar Lighthouse:', err.message);
    process.exitCode = 1;
  } finally {
    if (chrome) await chrome.kill();
    if (servidor) servidor.kill();
  }
})();
