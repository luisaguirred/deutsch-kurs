// Prueba la sincronización con un Gist real: dispositivo 1 responde una lección y se
// conecta; dispositivo 2 se conecta con el mismo token y debe ver el avance; luego
// dispositivo 2 aprueba otra y dispositivo 1 la recibe. Al final BORRA el Gist de prueba.
// Uso: TOKEN=... node tools/probar-sync.cjs   (sitio en :8090)
const { chromium } = require(process.env.HOME + '/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const BASE = process.env.BASE || 'http://localhost:8090/';
const TOKEN = process.env.TOKEN;
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/chromium' });
  const errores = [];
  const disp = async () => { const c = await b.newContext(); const p = await c.newPage(); p.on('pageerror', e => errores.push(e.message)); await p.goto(BASE); await p.waitForSelector('.niveles'); return p; };
  const responder = async (p, ruta) => {
    await p.goto(BASE + ruta); await p.waitForSelector('.pasos');
    await p.evaluate(() => { document.querySelector('input[data-q]')?.click(); }); // deja casi todo en blanco
    const n = await p.$$eval('.pasos [data-paso]', x => x.length);
    await p.click(`[data-paso="${n - 1}"]`); await p.click('[data-acc=enviar]'); await p.click('[data-acc=enviar-ya]');
    await p.waitForSelector('.calif');
  };
  const conectar = async p => {
    await p.goto(BASE + '#/ajustes'); await p.fill('#token', TOKEN); await p.click('[data-acc=conectar]');
    await p.waitForSelector('#sync .chip.bien', { timeout: 20000 });
  };
  const p1 = await disp();
  await responder(p1, '#/leccion/A1/3');
  await conectar(p1);
  const p2 = await disp();
  await conectar(p2);
  const tiene = async (p, k) => p.evaluate(k => !!window.Avance.estado.lessons[k], k);
  console.log('Disp. 2 recibió A1-03:', await tiene(p2, 'A1-03'));
  await responder(p2, '#/leccion/B2/5');
  await p2.evaluate(() => window.Avance.sincronizar());
  await p1.evaluate(() => window.Avance.sincronizar());
  console.log('Disp. 1 recibió B2-05:', await tiene(p1, 'B2-05'));
  const gist = await p1.evaluate(() => window.Avance.gist);
  const r = await fetch('https://api.github.com/gists/' + gist, { method: 'DELETE', headers: { Authorization: 'Bearer ' + TOKEN } });
  console.log('Gist de prueba borrado:', r.status === 204, '· errores:', errores.length ? errores : 'ninguno');
  await b.close();
})();
