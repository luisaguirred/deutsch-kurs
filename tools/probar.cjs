// Prueba en Chromium: abre cada lección, contesta todo correctamente sección por sección
// y verifica que la calificación sea 100 %, sin errores en la consola.
// Requiere el sitio servido en :8090 (python3 -m http.server 8090 -d docs).
// Uso: node tools/probar.cjs [A1-05 ...]   ·  CAPTURAS=1 guarda capturas en /tmp de la sesión
const { chromium } = require(process.env.HOME + '/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8090/';
const curso = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'data', 'curso.json')));
const filtro = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/chromium' });
  const ctx = await b.newContext({ viewport: { width: 1000, height: 800 } });
  const p = await ctx.newPage();
  const errores = [];
  p.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  p.on('pageerror', e => errores.push(e.message));
  await p.goto(BASE);
  await p.waitForSelector('.niveles');
  let fallos = 0, n = 0;
  for (const l of curso.levels) for (const x of l.lessons) {
    if (filtro.length && !filtro.includes(x.key)) continue;
    n++;
    const L = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'data', l.id.toLowerCase(), `L${String(x.n).padStart(2, '0')}.json`)));
    await p.goto(BASE + `#/leccion/${l.id}/${x.n}`);
    await p.waitForSelector('.pasos');
    if (await p.$('[data-acc=reintentar]')) { await p.click('[data-acc=reintentar]'); }
    for (let i = 0; i < L.sections.length; i++) {
      const s = L.sections[i];
      await p.evaluate(({ s }) => {
        for (const q of s.questions) {
          const sel = `[data-q="${q.id}"]`;
          if (q.type === 'radio') document.querySelector(`${sel}[value="${q.correct}"]`).click();
          else if (q.type === 'tf') document.querySelector(`${sel}[value="${q.correct}"]`).click();
          else if (q.type === 'check') q.correct.forEach(c => document.querySelector(`${sel}[value="${c}"]`).click());
          else if (q.type === 'match') q.pairs.forEach((_, k) => { const e = document.querySelector(`select${sel}[data-i="${k}"]`); e.value = String(k); e.dispatchEvent(new Event('change', { bubbles: true })); });
          else if (q.type === 'text') { const t = document.querySelector(sel); t.value = 'Test'; t.dispatchEvent(new Event('input', { bubbles: true })); }
        }
      }, { s });
      if (i < L.sections.length - 1) await p.click(`[data-ir="${i + 1}"]`);
    }
    await p.click('[data-acc=enviar]');
    const faltan = await p.$('.faltan');
    const calif = await p.textContent('.calif').catch(() => null);
    const ok = calif && calif.trim().startsWith('100') && !faltan;
    if (!ok || errores.length) { fallos++; console.log('FALLA', x.key, calif, faltan ? '(faltan preguntas)' : '', errores.splice(0).join(' | ')); }
    // Revisión: que se pinte sin errores
    await p.click('[data-acc=revisar]');
    await p.waitForSelector('.preg.revisada');
    if (await p.$('.preg.revisada.mal, .preg.revisada.medio')) { fallos++; console.log('FALLA revisión con errores marcados', x.key); }
  }
  if (process.env.CAPTURAS) {
    const dir = process.env.CAPTURAS;
    const tomas = [['inicio', ''], ['nivel', '#/nivel/A1'], ['leccion', '#/leccion/A2/3'], ['gramatica', '#/gramatica/B1/2'], ['tarjetas', '#/tarjetas'], ['ajustes', '#/ajustes']];
    for (const [vp, w, h] of [['pc', 1100, 900], ['cel', 390, 844]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const [nom, ruta] of tomas) { await p.goto(BASE + ruta); await p.waitForTimeout(500); await p.screenshot({ path: `${dir}/${vp}-${nom}.png`, fullPage: false }); }
    }
    // una lección nueva (sin intento) en el celular, sección de diálogo y de preguntas
    await p.evaluate(() => localStorage.clear()); await p.goto(BASE + '#/leccion/A1/2'); await p.waitForSelector('.pasos');
    await p.click('[data-paso="2"]'); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/cel-dialogo.png`, fullPage: true });
    await p.click('[data-paso="4"]'); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/cel-ejercicios.png` });
  }
  console.log(`${n} lecciones probadas, ${fallos} fallas.`);
  await b.close();
  process.exit(fallos ? 1 : 0);
})();
