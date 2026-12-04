'use strict';
/**
 * Genera reports/registro-de-pruebas.html: el registro formal de ejecución de pruebas.
 *
 * Une la especificación de casos (tests/casos/catalogo.js) con los resultados REALES de
 * Jest, Cucumber, Playwright, Stryker, k6, Lighthouse y ESLint, y adjunta la evidencia
 * (respuestas de la API, capturas de pantalla y métricas). Ningún resultado se escribe a mano.
 *
 * Uso: npm run reporte   (después de ejecutar las pruebas; `npm run demo` hace todo)
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { CASOS } = require('../tests/casos/catalogo');
const { DEFECTOS } = require('../tests/casos/defectos');
const { REVISIONES } = require('../tests/casos/revision-humana');

const RAIZ = path.join(__dirname, '..');
const REP = path.join(RAIZ, 'reports');
const IMG = path.join(REP, 'evidencias', 'img');

const leer = (rel) => {
  try { return JSON.parse(fs.readFileSync(path.join(RAIZ, rel), 'utf8')); } catch { return null; }
};
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pct = (n) => `${(Math.round(n * 10) / 10).toFixed(1)} %`;
const norm = (p) => String(p).replace(/\\/g, '/');

// ------------------------------------------------------------ Fuentes
const jest = leer('reports/jest-resultados.json');
const cucumber = leer('reports/cucumber.json');
const playwright = leer('reports/playwright-resultados.json');
const cobertura = leer('coverage/coverage-summary.json');
const mutacion = leer('reports/mutacion/mutation.json');
const k6 = leer('reports/k6-resumen.json');
const lighthouse = leer('reports/lighthouse/resumen.json');
const eslint = leer('reports/eslint.json');

// ------------------------------------------------------------ Normalización de resultados
const pruebasJest = [];
for (const archivo of jest?.testResults || []) {
  const rel = norm(path.relative(RAIZ, archivo.name));
  for (const a of archivo.assertionResults) {
    pruebasJest.push({ archivo: rel, grupo: a.ancestorTitles.join(' › '), titulo: a.title, estado: a.status, ms: a.duration || 0 });
  }
}

const escenariosBdd = [];
for (const f of cucumber || []) {
  for (const e of f.elements || []) {
    const pasos = e.steps.filter((s) => !s.hidden && s.keyword.trim() !== 'Before' && s.keyword.trim() !== 'After');
    const ok = e.steps.every((s) => s.result?.status === 'passed');
    escenariosBdd.push({ caracteristica: f.name, archivo: norm(f.uri), escenario: e.name, pasos: pasos.map((s) => `${s.keyword}${s.name}`), estado: ok ? 'passed' : 'failed' });
  }
}

const pruebasE2E = [];
function recorrer(suite, padres) {
  for (const sp of suite.specs || []) {
    for (const t of sp.tests) {
      const ultimo = t.results[t.results.length - 1] || {};
      const capturas = (ultimo.attachments || []).filter((a) => a.contentType === 'image/png' && a.path).map((a) => a.path);
      pruebasE2E.push({
        archivo: norm(sp.file), grupo: padres.join(' › '), titulo: sp.title, proyecto: t.projectName,
        estado: t.status === 'expected' ? 'passed' : t.status, ms: ultimo.duration || 0, capturas,
      });
    }
  }
  for (const s of suite.suites || []) recorrer(s, [...padres, s.title].filter(Boolean));
}
for (const s of playwright?.suites || []) recorrer(s, []);

// ------------------------------------------------------------ Métricas no funcionales
function metricasMutacion() {
  if (!mutacion) return null;
  const c = { Killed: 0, Timeout: 0, Survived: 0, NoCoverage: 0, CompileError: 0, RuntimeError: 0, Ignored: 0 };
  const porArchivo = [];
  for (const [archivo, datos] of Object.entries(mutacion.files)) {
    const local = { Killed: 0, Timeout: 0, Survived: 0, NoCoverage: 0 };
    for (const m of datos.mutants) {
      c[m.status] = (c[m.status] || 0) + 1;
      if (m.status in local) local[m.status] += 1;
    }
    const det = local.Killed + local.Timeout;
    const tot = det + local.Survived + local.NoCoverage;
    porArchivo.push({ archivo: norm(archivo), detectados: det, sobrevivientes: local.Survived, sinCobertura: local.NoCoverage, puntaje: tot ? (det / tot) * 100 : 100 });
  }
  const detectados = c.Killed + c.Timeout;
  const validos = detectados + c.Survived + c.NoCoverage;
  return { ...c, detectados, validos, puntaje: validos ? (detectados / validos) * 100 : 0, porArchivo };
}
const mut = metricasMutacion();

function metricasK6() {
  if (!k6?.metrics) return null;
  const m = k6.metrics;
  const dur = m.http_req_duration || {};
  const cat = m['http_req_duration{grupo:catalogo}'] || {};
  const chk = m.tiempo_checkout || {};
  const fallidas = m.http_req_failed || {};
  const tasaFallo = fallidas.value ?? fallidas.rate ?? 0;
  const checks = m.checks || {};
  const tasaChecks = checks.value ?? (checks.passes / Math.max(1, checks.passes + checks.fails));
  const r = {
    peticiones: m.http_reqs?.count || 0,
    rps: m.http_reqs?.rate || 0,
    vusMax: m.vus_max?.max || m.vus_max?.value || 0,
    p50: dur.med, p90: dur['p(90)'], p95: dur['p(95)'], max: dur.max,
    p95Catalogo: cat['p(95)'], p95Checkout: chk['p(95)'],
    tasaFallo, tasaChecks,
  };
  r.cumple = r.p95 < 2500 && (r.p95Checkout ?? 0) < 2500 && r.tasaFallo < 0.01 && r.tasaChecks > 0.99;
  return r;
}
const carga = metricasK6();

const lint = eslint ? {
  archivos: eslint.length,
  errores: eslint.reduce((a, f) => a + f.errorCount, 0),
  advertencias: eslint.reduce((a, f) => a + f.warningCount, 0),
} : null;

// ------------------------------------------------------------ Resolución de cada caso
fs.mkdirSync(IMG, { recursive: true });

function copiarCaptura(ruta, id, i) {
  try {
    const destino = path.join(IMG, `${id}-${i}.png`);
    fs.copyFileSync(ruta, destino);
    return `evidencias/img/${id}-${i}.png`;
  } catch { return null; }
}

function resolver(caso) {
  const resultado = { ejecutadas: 0, aprobadas: 0, detalle: [], capturas: [], metricas: null, noEjecutado: false };
  for (const a of caso.auto) {
    if (a.herramienta === 'jest') {
      const encontradas = pruebasJest.filter((p) => p.archivo.endsWith(a.archivo) && `${p.grupo} ${p.titulo}`.includes(a.prueba));
      if (!encontradas.length) resultado.noEjecutado = true;
      for (const p of encontradas) {
        resultado.ejecutadas += 1;
        if (p.estado === 'passed') resultado.aprobadas += 1;
        resultado.detalle.push(`[Jest] ${p.titulo} — ${p.estado === 'passed' ? 'aprobada' : p.estado} (${p.ms} ms)`);
      }
    } else if (a.herramienta === 'cucumber') {
      const encontrados = escenariosBdd.filter((e) => e.caracteristica === a.archivo && e.escenario.includes(a.prueba));
      if (!encontrados.length) resultado.noEjecutado = true;
      for (const e of encontrados) {
        resultado.ejecutadas += 1;
        if (e.estado === 'passed') resultado.aprobadas += 1;
        resultado.detalle.push(`[Cucumber] ${e.escenario || '(escenario)'} — ${e.estado === 'passed' ? 'aprobado' : e.estado} (${e.pasos.length} pasos)`);
      }
    } else if (a.herramienta === 'playwright') {
      const encontradas = pruebasE2E.filter((p) => p.archivo.endsWith(a.archivo) && p.titulo.includes(a.prueba)
        && (!a.proyecto || p.proyecto === a.proyecto) && (!a.grupo || p.grupo.includes(a.grupo)));
      if (!encontradas.length) resultado.noEjecutado = true;
      for (const p of encontradas) {
        resultado.ejecutadas += 1;
        if (p.estado === 'passed') resultado.aprobadas += 1;
        resultado.detalle.push(`[Playwright · ${p.proyecto}] ${p.titulo} — ${p.estado === 'passed' ? 'aprobada' : p.estado} (${(p.ms / 1000).toFixed(1)} s)`);
        if (resultado.capturas.length < 4) {
          for (const c of p.capturas) {
            const rel = copiarCaptura(c, caso.id, resultado.capturas.length + 1);
            if (rel) resultado.capturas.push({ ruta: rel, pie: `${p.titulo} (${p.proyecto})` });
          }
        }
      }
    } else if (a.herramienta === 'k6') {
      if (!carga) { resultado.noEjecutado = true; continue; }
      resultado.ejecutadas += 1;
      if (carga.cumple) resultado.aprobadas += 1;
      resultado.metricas = {
        'Peticiones totales': `${carga.peticiones} (${carga.rps.toFixed(1)} req/s)`,
        'Usuarios virtuales máx.': carga.vusMax,
        'Mediana · P90 · P95': `${carga.p50?.toFixed(1)} ms · ${carga.p90?.toFixed(1)} ms · ${carga.p95?.toFixed(1)} ms`,
        'P95 catálogo': `${carga.p95Catalogo?.toFixed(1)} ms`,
        'P95 checkout': `${carga.p95Checkout?.toFixed(1)} ms`,
        'Tasa de peticiones fallidas': pct(carga.tasaFallo * 100),
        'Checks aprobados': pct(carga.tasaChecks * 100),
      };
      resultado.detalle.push(`[k6] umbrales ${carga.cumple ? 'cumplidos' : 'NO cumplidos'}`);
    } else if (a.herramienta === 'lighthouse') {
      if (!lighthouse) { resultado.noEjecutado = true; continue; }
      resultado.ejecutadas += 1;
      if (lighthouse.cumple) resultado.aprobadas += 1;
      resultado.metricas = Object.fromEntries(lighthouse.paginas.map((p) => [`Página «${p.pagina}»`, `accesibilidad ${p.accesibilidad} · buenas prácticas ${p.buenasPracticas} · SEO ${p.seo}`]));
      resultado.detalle.push(`[Lighthouse] umbral ${lighthouse.umbral}: ${lighthouse.cumple ? 'cumplido' : 'NO cumplido'} — reportes en reports/lighthouse/`);
    } else if (a.herramienta === 'stryker') {
      if (!mut) { resultado.noEjecutado = true; continue; }
      resultado.ejecutadas += 1;
      if (mut.puntaje >= 70) resultado.aprobadas += 1;
      resultado.metricas = {
        'Puntaje de mutación': pct(mut.puntaje),
        'Mutantes detectados (muertos + timeout)': mut.detectados,
        'Mutantes sobrevivientes': mut.Survived,
        'Mutantes sin cobertura': mut.NoCoverage,
        'Mutantes inválidos (error de ejecución)': mut.RuntimeError + mut.CompileError,
      };
      resultado.detalle.push('[Stryker] reporte interactivo en reports/mutacion/index.html');
    } else if (a.herramienta === 'eslint') {
      if (!lint) { resultado.noEjecutado = true; continue; }
      resultado.ejecutadas += 1;
      if (lint.errores === 0) resultado.aprobadas += 1;
      resultado.metricas = { 'Archivos analizados': lint.archivos, Errores: lint.errores, Advertencias: lint.advertencias };
      resultado.detalle.push(`[ESLint] ${lint.errores} errores, ${lint.advertencias} advertencias`);
    }
  }
  const ruta = path.join(REP, 'evidencias', `${caso.id}.json`);
  if (fs.existsSync(ruta)) resultado.evidenciaApi = fs.readFileSync(ruta, 'utf8');
  if (resultado.ejecutadas === 0) resultado.estado = 'No ejecutado';
  else if (resultado.aprobadas === resultado.ejecutadas && !resultado.noEjecutado) resultado.estado = 'Aprobado';
  else if (resultado.aprobadas === resultado.ejecutadas) resultado.estado = 'Parcial';
  else resultado.estado = 'Fallido';
  return resultado;
}

const resueltos = CASOS.map((c) => ({ caso: c, r: resolver(c) }));

// ------------------------------------------------------------ Indicadores globales
const conteo = (lista) => ({ total: lista.length, ok: lista.filter((x) => x.estado === 'passed').length });
const cJest = conteo(pruebasJest);
const cBdd = conteo(escenariosBdd);
const cE2E = conteo(pruebasE2E);
const totalAuto = cJest.total + cBdd.total + cE2E.total;
const okAuto = cJest.ok + cBdd.ok + cE2E.ok;
const tasaAprobacion = totalAuto ? (okAuto / totalAuto) * 100 : 0;
const casosOk = resueltos.filter((x) => x.r.estado === 'Aprobado').length;
const cov = cobertura?.total;
const lineasCodigo = (() => {
  let n = 0;
  const contar = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) contar(p);
      else if (f.name.endsWith('.js')) n += fs.readFileSync(p, 'utf8').split('\n').filter((l) => l.trim() && !/^\s*(\/\/|\*|\/\*)/.test(l)).length;
    }
  };
  contar(path.join(RAIZ, 'src'));
  contar(path.join(RAIZ, 'public', 'js'));
  return n;
})();
const kloc = lineasCodigo / 1000;
const criticosAbiertos = DEFECTOS.filter((d) => d.estado !== 'Cerrado' && ['Alta', 'Crítica'].includes(d.severidad)).length;

const metricas = [
  ['Tasa de aprobación (Madurez)', '(casos exitosos / ejecutados) × 100', '≥ 95 %', totalAuto ? pct(tasaAprobacion) : '—', tasaAprobacion >= 95],
  ['Cobertura de líneas (Mantenibilidad)', 'líneas ejecutadas / líneas totales × 100', '≥ 75 %', cov ? pct(cov.lines.pct) : '—', cov ? cov.lines.pct >= 75 : null],
  ['Cobertura de ramas', 'ramas ejecutadas / ramas totales × 100', '≥ 75 %', cov ? pct(cov.branches.pct) : '—', cov ? cov.branches.pct >= 75 : null],
  ['Puntaje de mutación', 'mutantes detectados / mutantes válidos × 100', '≥ 70 %', mut ? pct(mut.puntaje) : '—', mut ? mut.puntaje >= 70 : null],
  ['Densidad de defectos críticos abiertos (Fiabilidad)', 'defectos bloqueantes abiertos / KLOC', '≤ 1.0', `${(criticosAbiertos / kloc).toFixed(2)} (${criticosAbiertos} / ${kloc.toFixed(2)} KLOC)`, criticosAbiertos / kloc <= 1],
  ['Tiempo de respuesta P95 (Eficiencia)', 'percentil 95 de http_req_duration en k6', '≤ 2 500 ms', carga ? `${carga.p95.toFixed(1)} ms` : '—', carga ? carga.p95 <= 2500 : null],
  ['Tasa de fallos bajo carga (Fiabilidad, RNF-05)', 'peticiones fallidas / totales', '< 1 %', carga ? pct(carga.tasaFallo * 100) : '—', carga ? carga.tasaFallo < 0.01 : null],
  ['Accesibilidad Lighthouse (Usabilidad)', 'puntaje mínimo entre páginas auditadas', '≥ 90', lighthouse ? String(Math.min(...lighthouse.paginas.map((p) => p.accesibilidad))) : '—', lighthouse ? lighthouse.cumple : null],
  ['Violaciones WCAG 2.1 AA (axe)', 'violaciones en pantallas auditadas', '0', pruebasE2E.length ? (pruebasE2E.filter((p) => p.grupo.includes('WCAG') && p.estado !== 'passed').length === 0 ? '0' : 'Hay violaciones') : '—', pruebasE2E.length ? pruebasE2E.filter((p) => p.grupo.includes('WCAG')).every((p) => p.estado === 'passed') : null],
  ['Errores de análisis estático', 'errores reportados por ESLint', '0', lint ? String(lint.errores) : '—', lint ? lint.errores === 0 : null],
];

// ------------------------------------------------------------ HTML
const insignia = (estado) => {
  const clase = { Aprobado: 'ok', Cumple: 'ok', Fallido: 'mal', 'No cumple': 'mal', Parcial: 'aviso', 'No ejecutado': 'gris' }[estado] || 'gris';
  return `<span class="insignia ${clase}">${esc(estado)}</span>`;
};
const cumpleTxt = (v) => (v === null ? insignia('No ejecutado') : insignia(v ? 'Cumple' : 'No cumple'));

function revisionHtml(id) {
  const rev = REVISIONES[id];
  if (!rev) return '<p class="tenue">Pendiente: un integrante debe recalcular el resultado esperado, revisar la evidencia y registrarlo en <code>tests/casos/revision-humana.js</code>.</p>';
  return `${insignia(rev.conforme ? 'Aprobado' : 'Fallido').replace('Aprobado', 'Conforme').replace('Fallido', 'Observado')} <b>${esc(rev.revisor)}</b> · ${esc(rev.fecha)}<br>${esc(rev.observacion || '')}`;
}

function tablaCaso({ caso, r }) {
  const lista = (xs) => `<ol>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;
  const datos = Object.keys(caso.datos || {}).length
    ? `<ul class="datos">${Object.entries(caso.datos).map(([k, v]) => `<li><b>${esc(k)}:</b> ${esc(Array.isArray(v) ? v.join(' · ') : typeof v === 'object' ? JSON.stringify(v) : v)}</li>`).join('')}</ul>`
    : '<p class="tenue">—</p>';
  const obtenido = r.estado === 'No ejecutado'
    ? '<p class="tenue">La prueba no se ejecutó en esta corrida. Ejecute <code>npm run demo</code>.</p>'
    : `<p><b>${r.aprobadas} de ${r.ejecutadas}</b> verificaciones automatizadas aprobadas.</p><ul class="detalle">${r.detalle.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`;
  const metricasHtml = r.metricas ? `<table class="mini">${Object.entries(r.metricas).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>` : '';
  const evid = [];
  if (r.evidenciaApi) evid.push(`<details><summary>Evidencia de la API (petición, respuesta y estado de la BD)</summary><pre>${esc(r.evidenciaApi.length > 6000 ? `${r.evidenciaApi.slice(0, 6000)}\n…` : r.evidenciaApi)}</pre></details>`);
  if (r.capturas.length) evid.push(`<div class="capturas">${r.capturas.map((c) => `<figure><a href="${esc(c.ruta)}"><img src="${esc(c.ruta)}" alt="Captura de pantalla: ${esc(c.pie)}" loading="lazy"></a><figcaption>${esc(c.pie)}</figcaption></figure>`).join('')}</div>`);
  if (!evid.length && r.metricas) evid.push('<p class="tenue">Métricas de la herramienta (ver tabla en «Resultado obtenido»).</p>');
  if (!evid.length) evid.push('<p class="tenue">Registro de ejecución de la herramienta (ver «Resultado obtenido»).</p>');

  return `<article class="caso" id="${esc(caso.id)}">
  <header><h3><span class="id">${esc(caso.id)}</span> ${esc(caso.titulo)}</h3>${insignia(r.estado)}</header>
  <table class="ficha">
    <tr><th>Requisito</th><td>${esc(caso.requisito)}</td><th>Nivel</th><td>${esc(caso.nivel)}</td></tr>
    <tr><th>Tipo</th><td>${esc(caso.tipo)}</td><th>Técnica</th><td>${esc(caso.tecnica)}</td></tr>
    <tr><th>Prioridad</th><td>${esc(caso.prioridad)}</td><th>Automatización</th><td>${esc([...new Set(caso.auto.map((a) => a.herramienta))].join(', '))}</td></tr>
    <tr><th>Precondiciones</th><td colspan="3">${lista(caso.precondiciones)}</td></tr>
    <tr><th>Pasos</th><td colspan="3">${lista(caso.pasos)}</td></tr>
    <tr><th>Datos de entrada</th><td colspan="3">${datos}</td></tr>
    <tr><th>Resultado esperado</th><td colspan="3">${esc(caso.esperado)}</td></tr>
    <tr><th>Resultado obtenido</th><td colspan="3">${obtenido}${metricasHtml}</td></tr>
    <tr><th>Evidencia</th><td colspan="3">${evid.join('')}</td></tr>
    <tr><th>Revisión humana</th><td colspan="3">${revisionHtml(caso.id)}</td></tr>
  </table>
</article>`;
}

const filasTodas = (lista, cols) => lista.map((p, i) => `<tr><td>${i + 1}</td>${cols.map((c) => `<td>${esc(c(p))}</td>`).join('')}<td>${insignia(p.estado === 'passed' ? 'Aprobado' : 'Fallido')}</td></tr>`).join('');

const fecha = new Date();
const html = `<!doctype html>
<html lang="es-PE">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Registro de ejecución de pruebas – AyniMarket</title>
<style>
  :root { --tierra:#7C2D12; --arcilla:#B23A0C; --musgo:#166534; --musgo-c:#DCFCE7; --crema:#F4EDE3; --borde:#D6CFC4; --texto:#1C1917; --gris:#57534E; --rojo:#B91C1C; }
  * { box-sizing: border-box; }
  body { margin:0; font: 15px/1.55 system-ui, "Segoe UI", Roboto, sans-serif; color:var(--texto); background:#FBF7F1; }
  header.portada { background:var(--tierra); color:#fff; padding:28px 24px; }
  header.portada h1 { margin:0 0 4px; font-family: Georgia, serif; font-size:1.9rem; }
  header.portada p { margin:0; opacity:.9; }
  .telar { height:8px; background: repeating-linear-gradient(90deg,#7C2D12 0 18px,#F5B700 18px 24px,#166534 24px 40px,#F5B700 40px 46px,#B23A0C 46px 64px); }
  main { max-width:1180px; margin:0 auto; padding:24px 16px 60px; }
  h2 { font-family: Georgia, serif; color:var(--tierra); margin:36px 0 12px; border-bottom:2px solid var(--borde); padding-bottom:6px; }
  h3 { margin:0; font-size:1.05rem; color:var(--tierra); }
  nav.indice a { margin-right:14px; color:var(--tierra); font-weight:600; }
  .tarjetas { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:12px; }
  .tarjeta { background:#fff; border:1px solid var(--borde); border-left:6px solid var(--musgo); border-radius:10px; padding:12px 14px; }
  .tarjeta b { display:block; font-size:1.6rem; }
  .tarjeta span { color:var(--gris); font-size:.9rem; }
  table { width:100%; border-collapse:collapse; background:#fff; }
  th, td { border:1px solid var(--borde); padding:6px 9px; text-align:left; vertical-align:top; }
  thead th { background:var(--tierra); color:#fff; }
  table.ficha th { background:var(--crema); width:150px; }
  table.mini { margin-top:8px; width:auto; } table.mini th { background:var(--crema); font-weight:600; }
  .caso { background:#fff; border:1px solid var(--borde); border-radius:12px; padding:14px; margin:0 0 18px; }
  .caso > header { display:flex; justify-content:space-between; gap:10px; align-items:center; margin-bottom:10px; }
  .id { font-family: ui-monospace, Consolas, monospace; background:var(--crema); padding:1px 6px; border-radius:4px; }
  .insignia { display:inline-block; padding:2px 10px; border-radius:999px; font-weight:700; font-size:.82rem; white-space:nowrap; }
  .insignia.ok { background:var(--musgo-c); color:var(--musgo); } .insignia.mal { background:#FEE2E2; color:var(--rojo); }
  .insignia.aviso { background:#FEF3C7; color:#92400E; } .insignia.conforme { background:#DCFCE7; color:#166534; } .insignia.gris { background:#E7E5E4; color:#44403C; }
  ol, ul { margin:0; padding-left:20px; } .datos, .detalle { padding-left:18px; }
  .tenue { color:var(--gris); margin:0; }
  pre { background:#F7F4EF; border:1px solid var(--borde); padding:10px; overflow:auto; font-size:12px; max-height:360px; }
  details summary { cursor:pointer; font-weight:600; color:var(--tierra); }
  .capturas { display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:10px; margin-top:8px; }
  figure { margin:0; } figure img { width:100%; border:1px solid var(--borde); border-radius:6px; } figcaption { font-size:.8rem; color:var(--gris); }
  code { background:var(--crema); padding:1px 5px; border-radius:4px; }
  @media print { details { display:block; } details > * { display:block; } .caso { break-inside: avoid; } }
</style>
</head>
<body>
<header class="portada">
  <h1>Registro de ejecución de pruebas – AyniMarket</h1>
  <p>Generado automáticamente el ${esc(fecha.toLocaleString('es-PE'))} a partir de los reportes de Jest, Cucumber, Playwright, Stryker, k6, Lighthouse y ESLint.</p>
</header>
<div class="telar" aria-hidden="true"></div>
<main>
  <nav class="indice" aria-label="Secciones">
    <a href="#resumen">Resumen</a><a href="#metricas">Métricas</a><a href="#casos">Casos de prueba</a><a href="#defectos">Defectos</a><a href="#automatizadas">Todas las pruebas</a><a href="#entorno">Entorno</a>
  </nav>

  <h2 id="resumen">1. Resumen de la ejecución</h2>
  <div class="tarjetas">
    <div class="tarjeta"><b>${okAuto}/${totalAuto}</b><span>pruebas automatizadas aprobadas</span></div>
    <div class="tarjeta"><b>${casosOk}/${resueltos.length}</b><span>casos formales aprobados</span></div>
    <div class="tarjeta"><b>${resueltos.filter((x) => REVISIONES[x.caso.id]).length}/${resueltos.length}</b><span>casos con revisión humana</span></div>
    <div class="tarjeta"><b>${cov ? pct(cov.lines.pct) : '—'}</b><span>cobertura de líneas</span></div>
    <div class="tarjeta"><b>${mut ? pct(mut.puntaje) : '—'}</b><span>puntaje de mutación</span></div>
    <div class="tarjeta"><b>${carga ? `${carga.p95.toFixed(0)} ms` : '—'}</b><span>P95 con ${carga ? carga.vusMax : 50} usuarios</span></div>
    <div class="tarjeta"><b>${lighthouse ? Math.min(...lighthouse.paginas.map((p) => p.accesibilidad)) : '—'}</b><span>accesibilidad Lighthouse</span></div>
  </div>
  <table style="margin-top:14px">
    <thead><tr><th>Suite</th><th>Herramienta</th><th>Ejecutadas</th><th>Aprobadas</th><th>Fallidas</th></tr></thead>
    <tbody>
      <tr><td>Unitarias + integración</td><td>Jest + Supertest</td><td>${cJest.total}</td><td>${cJest.ok}</td><td>${cJest.total - cJest.ok}</td></tr>
      <tr><td>Aceptación BDD</td><td>Cucumber (Gherkin)</td><td>${cBdd.total}</td><td>${cBdd.ok}</td><td>${cBdd.total - cBdd.ok}</td></tr>
      <tr><td>E2E y accesibilidad</td><td>Playwright + axe-core</td><td>${cE2E.total}</td><td>${cE2E.ok}</td><td>${cE2E.total - cE2E.ok}</td></tr>
    </tbody>
  </table>

  <h2 id="metricas">2. Métricas de calidad (ISO/IEC 25010)</h2>
  <table>
    <thead><tr><th>Métrica</th><th>Fórmula</th><th>Meta</th><th>Obtenido</th><th>Estado</th></tr></thead>
    <tbody>${metricas.map(([n, f, m, o, c]) => `<tr><td>${esc(n)}</td><td>${esc(f)}</td><td>${esc(m)}</td><td>${esc(o)}</td><td>${cumpleTxt(c)}</td></tr>`).join('')}</tbody>
  </table>
  ${mut ? `<h3 style="margin-top:18px">Mutación por archivo</h3><table><thead><tr><th>Archivo</th><th>Detectados</th><th>Sobrevivientes</th><th>Sin cobertura</th><th>Puntaje</th></tr></thead><tbody>${mut.porArchivo.map((f) => `<tr><td>${esc(f.archivo)}</td><td>${f.detectados}</td><td>${f.sobrevivientes}</td><td>${f.sinCobertura}</td><td>${pct(f.puntaje)}</td></tr>`).join('')}</tbody></table>` : ''}
  ${cobertura ? `<h3 style="margin-top:18px">Cobertura por archivo</h3><table><thead><tr><th>Archivo</th><th>Líneas</th><th>Ramas</th><th>Funciones</th></tr></thead><tbody>${Object.entries(cobertura).filter(([k]) => k !== 'total').map(([k, v]) => `<tr><td>${esc(norm(path.relative(RAIZ, k)))}</td><td>${pct(v.lines.pct)}</td><td>${pct(v.branches.pct)}</td><td>${pct(v.functions.pct)}</td></tr>`).join('')}</tbody></table>` : ''}

  <h2 id="casos">3. Especificación y resultado de casos de prueba (IEEE 829)</h2>
  <table>
    <thead><tr><th>ID</th><th>Caso</th><th>Requisito</th><th>Nivel</th><th>Tipo</th><th>Estado</th></tr></thead>
    <tbody>${resueltos.map(({ caso, r }) => `<tr><td><a href="#${esc(caso.id)}">${esc(caso.id)}</a></td><td>${esc(caso.titulo)}</td><td>${esc(caso.requisito)}</td><td>${esc(caso.nivel)}</td><td>${esc(caso.tipo)}</td><td>${insignia(r.estado)}</td></tr>`).join('')}</tbody>
  </table>
  <div style="margin-top:18px">${resueltos.map(tablaCaso).join('\n')}</div>

  <h2 id="defectos">4. Registro de defectos</h2>
  <table>
    <thead><tr><th>ID</th><th>Descripción</th><th>Severidad</th><th>Detectado por</th><th>Causa</th><th>Corrección</th><th>Prueba de regresión</th><th>Estado</th></tr></thead>
    <tbody>${DEFECTOS.map((d) => `<tr><td>${esc(d.id)}</td><td>${esc(d.descripcion)}</td><td>${esc(d.severidad)}</td><td>${esc(d.detectadoPor)}</td><td>${esc(d.causa)}</td><td>${esc(d.correccion)}</td><td>${esc(d.regresion)}</td><td>${insignia(d.estado === 'Cerrado' ? 'Aprobado' : 'Fallido').replace('Aprobado', 'Cerrado').replace('Fallido', 'Abierto')}</td></tr>`).join('')}</tbody>
  </table>

  <h2 id="automatizadas">5. Todas las pruebas automatizadas</h2>
  <details><summary>Jest – ${cJest.ok}/${cJest.total}</summary>
    <table><thead><tr><th>#</th><th>Archivo</th><th>Grupo</th><th>Prueba</th><th>ms</th><th>Estado</th></tr></thead><tbody>${filasTodas(pruebasJest, [(p) => p.archivo, (p) => p.grupo, (p) => p.titulo, (p) => p.ms])}</tbody></table></details>
  <details><summary>Cucumber – ${cBdd.ok}/${cBdd.total}</summary>
    <table><thead><tr><th>#</th><th>Característica</th><th>Escenario</th><th>Pasos</th><th>Estado</th></tr></thead><tbody>${filasTodas(escenariosBdd, [(e) => e.caracteristica, (e) => e.escenario, (e) => e.pasos.length])}</tbody></table></details>
  <details><summary>Playwright – ${cE2E.ok}/${cE2E.total}</summary>
    <table><thead><tr><th>#</th><th>Proyecto</th><th>Grupo</th><th>Prueba</th><th>s</th><th>Estado</th></tr></thead><tbody>${filasTodas(pruebasE2E, [(p) => p.proyecto, (p) => p.grupo, (p) => p.titulo, (p) => (p.ms / 1000).toFixed(1)])}</tbody></table></details>

  <h2 id="entorno">6. Entorno y reproducción</h2>
  <table>
    <tr><th>Sistema operativo</th><td>${esc(`${os.type()} ${os.release()} (${os.arch()})`)}</td></tr>
    <tr><th>Node.js</th><td>${esc(process.version)}</td></tr>
    <tr><th>Base de datos de pruebas</th><td>SQLite integrado (node:sqlite) en memoria, limpia por archivo/escenario</td></tr>
    <tr><th>Tamaño del código</th><td>${lineasCodigo} líneas sin comentarios (${kloc.toFixed(2)} KLOC) en src/ y public/js/</td></tr>
    <tr><th>Reproducir</th><td><code>npm install</code> → <code>npx playwright install chromium</code> → <code>npm run demo</code></td></tr>
    <tr><th>Reportes detallados</th><td>coverage/index.html · reports/cucumber.html · reports/playwright/index.html · reports/mutacion/index.html · reports/lighthouse/*.html</td></tr>
  </table>
</main>
</body>
</html>`;

fs.writeFileSync(path.join(REP, 'registro-de-pruebas.html'), html);
console.log(`Registro generado: ${norm(path.relative(RAIZ, path.join(REP, 'registro-de-pruebas.html')))}`);
console.log(`Casos formales: ${casosOk}/${resueltos.length} aprobados · Pruebas automatizadas: ${okAuto}/${totalAuto}`);
const pendientes = resueltos.filter((x) => x.r.estado !== 'Aprobado');
if (pendientes.length) console.log(`Casos no aprobados o no ejecutados: ${pendientes.map((x) => `${x.caso.id} (${x.r.estado})`).join(', ')}`);
