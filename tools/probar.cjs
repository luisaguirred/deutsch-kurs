// Prueba en Chromium: abre cada lección y cada práctica, contesta todo correctamente sección por sección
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
  const items = [];
  for (const l of curso.levels) for (const x of l.lessons) {
    items.push({ key: x.key, url: `#/leccion/${l.id}/${x.n}`, file: `${l.id.toLowerCase()}/L${String(x.n).padStart(2, '0')}.json` });
    for (const f of x.forms || []) items.push({ key: f.key, url: `#/practica/${l.id}/${x.n}/${f.p}`, file: `${l.id.toLowerCase()}/${f.key}.json` });
  }
  for (const x of items) {
    if (filtro.length && !filtro.some(f => x.key === f || x.key.startsWith(f + '-'))) continue;
    n++;
    const L = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'data', x.file)));
    await p.goto(BASE + x.url);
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
  // Explicaciones: una práctica enviada en blanco debe mostrar «¿Por qué?» en cada reactivo
  const pr = items.find(x => /-P\d$/.test(x.key));
  if (pr) {
    await p.goto(BASE + '#/ajustes'); await p.evaluate(() => localStorage.clear()); await p.reload();
    await p.goto(BASE + pr.url); await p.waitForSelector('.pasos');
    const ult = await p.$$eval('.pasos [data-paso]:not([data-paso=res])', bs => bs.length - 1);
    await p.click(`[data-paso="${ult}"]`); await p.click('[data-acc=enviar]'); await p.click('[data-acc=enviar-ya]');
    await p.click('[data-acc=revisar]'); await p.waitForSelector('.preg.revisada');
    const L = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'data', pr.file)));
    let malas = 0, exps = 0;
    for (let i = 0; i < L.sections.length; i++) {
      if (!L.sections[i].questions.some(q => q.points > 0)) continue;
      await p.click(`[data-paso="${i}"]`);
      malas += (await p.$$('.preg.revisada.mal')).length; exps += (await p.$$('.explica')).length;
    }
    if (!malas || malas !== exps) { fallos++; console.log('FALLA explicaciones', pr.key, malas, 'errores', exps, 'explicaciones'); }
    else console.log(`Explicaciones ${pr.key}: ${exps} de ${malas} errores.`);
    for (const r of ['#/plan', '#/horas', '#/nivel/A1', '#/']) { await p.goto(BASE + r); await p.waitForTimeout(300); }
    // Diccionario: una forma conjugada se encuentra, y tocar una palabra del diálogo abre su significado
    await p.goto(BASE + '#/diccionario/gegangen'); await p.waitForSelector('.dic-forma .dic-e', { timeout: 10000 });
    if (!/gehen/.test(await p.textContent('.dic-forma'))) { fallos++; console.log('FALLA', 'Diccionario: «gegangen» no lleva a «gehen»'); }
    await p.goto(BASE + '#/leccion/A1/5'); await p.waitForSelector('.pasos'); await p.click('[data-paso="2"]'); await p.waitForSelector('.dialogo .linea');
    const pt = await p.evaluate(() => { const el = document.querySelector('.dialogo .linea'); const tn = [...el.childNodes].find(n => n.nodeType === 3 && /\p{L}{4,}/u.test(n.textContent)); const m = /\p{L}{4,}/u.exec(tn.textContent); const r = document.createRange(); r.setStart(tn, m.index); r.setEnd(tn, m.index + m[0].length); const q = r.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
    await p.mouse.click(pt.x, pt.y);
    if (!(await p.waitForSelector('#globo.dic:not([hidden]) .dic-e', { timeout: 5000 }).catch(() => null))) { fallos++; console.log('FALLA', 'Diccionario: tocar una palabra no mostró su significado'); }
    else console.log('Diccionario: búsqueda y toque en el texto, bien.');
    if (errores.length) { fallos++; console.log('FALLA vistas nuevas', errores.splice(0).join(' | ')); }
  }
  if (process.env.CAPTURAS) {
    const dir = process.env.CAPTURAS;
    const tomas = [['inicio', ''], ['nivel', '#/nivel/A1'], ['leccion', '#/leccion/A2/3'], ['practica', '#/practica/A1/5/2'], ['plan', '#/plan'], ['horas', '#/horas'], ['gramatica', '#/gramatica/B1/2'], ['tarjetas', '#/tarjetas'], ['diccionario', '#/diccionario/Haus'], ['ajustes', '#/ajustes']];
    for (const [vp, w, h] of [['pc', 1100, 900], ['cel', 390, 844]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const [nom, ruta] of tomas) { await p.goto(BASE + ruta); await p.waitForTimeout(500); await p.screenshot({ path: `${dir}/${vp}-${nom}.png`, fullPage: false }); }
    }
    // una lección nueva (sin intento) en el celular, sección de diálogo y de preguntas
    await p.evaluate(() => localStorage.clear()); await p.goto(BASE + '#/leccion/A1/2'); await p.waitForSelector('.pasos');
    await p.click('[data-paso="2"]'); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/cel-dialogo.png`, fullPage: true });
    await p.click('[data-paso="4"]'); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/cel-ejercicios.png` });
  }
  console.log(`${n} formularios probados (lecciones y prácticas), ${fallos} fallas.`);
  await b.close();
  process.exit(fallos ? 1 : 0);
})();
