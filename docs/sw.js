// Service worker de Deutsch A1–C2 (lo genera tools/build.mjs: no editar docs/sw.js).
// - El sitio y las lecciones se guardan al instalar: funcionan sin internet.
// - Los videos no se guardan (pesan mucho): necesitan internet.
// - Los audios se guardan la primera vez que se escuchan o al descargar un nivel en Ajustes.
const VERSION = "cc255dee2733";
const SHELL = ["./","css/app.css","data/a1/A1-01-P1.json","data/a1/A1-01-P2.json","data/a1/A1-01-P3.json","data/a1/A1-01-P4.json","data/a1/A1-02-P1.json","data/a1/A1-02-P2.json","data/a1/A1-02-P3.json","data/a1/A1-02-P4.json","data/a1/A1-03-P1.json","data/a1/A1-03-P2.json","data/a1/A1-03-P3.json","data/a1/A1-03-P4.json","data/a1/A1-04-P1.json","data/a1/A1-04-P2.json","data/a1/A1-04-P3.json","data/a1/A1-04-P4.json","data/a1/A1-05-P1.json","data/a1/A1-05-P2.json","data/a1/A1-05-P3.json","data/a1/A1-05-P4.json","data/a1/A1-06-P1.json","data/a1/A1-06-P2.json","data/a1/A1-06-P3.json","data/a1/A1-06-P4.json","data/a1/A1-07-P1.json","data/a1/A1-07-P2.json","data/a1/A1-07-P3.json","data/a1/A1-07-P4.json","data/a1/A1-08-P1.json","data/a1/A1-08-P2.json","data/a1/A1-08-P3.json","data/a1/A1-08-P4.json","data/a1/A1-09-P1.json","data/a1/A1-09-P2.json","data/a1/A1-09-P3.json","data/a1/A1-09-P4.json","data/a1/A1-10-P1.json","data/a1/A1-10-P2.json","data/a1/A1-10-P3.json","data/a1/A1-10-P4.json","data/a1/A1-11-P1.json","data/a1/A1-11-P2.json","data/a1/A1-11-P3.json","data/a1/A1-11-P4.json","data/a1/A1-12-P1.json","data/a1/A1-12-P2.json","data/a1/A1-12-P3.json","data/a1/A1-12-P4.json","data/a1/L01.json","data/a1/L02.json","data/a1/L03.json","data/a1/L04.json","data/a1/L05.json","data/a1/L06.json","data/a1/L07.json","data/a1/L08.json","data/a1/L09.json","data/a1/L10.json","data/a1/L11.json","data/a1/L12.json","data/a1/L13.json","data/a2/L01.json","data/a2/L02.json","data/a2/L03.json","data/a2/L04.json","data/a2/L05.json","data/a2/L06.json","data/a2/L07.json","data/a2/L08.json","data/a2/L09.json","data/a2/L10.json","data/a2/L11.json","data/a2/L12.json","data/a2/L13.json","data/b1/L01.json","data/b1/L02.json","data/b1/L03.json","data/b1/L04.json","data/b1/L05.json","data/b1/L06.json","data/b1/L07.json","data/b1/L08.json","data/b1/L09.json","data/b1/L10.json","data/b1/L11.json","data/b1/L12.json","data/b1/L13.json","data/b2/L01.json","data/b2/L02.json","data/b2/L03.json","data/b2/L04.json","data/b2/L05.json","data/b2/L06.json","data/b2/L07.json","data/b2/L08.json","data/b2/L09.json","data/b2/L10.json","data/b2/L11.json","data/b2/L12.json","data/b2/L13.json","data/c1/L01.json","data/c1/L02.json","data/c1/L03.json","data/c1/L04.json","data/c1/L05.json","data/c1/L06.json","data/c1/L07.json","data/c1/L08.json","data/c1/L09.json","data/c1/L10.json","data/c1/L11.json","data/c1/L12.json","data/c1/L13.json","data/c2/L01.json","data/c2/L02.json","data/c2/L03.json","data/c2/L04.json","data/c2/L05.json","data/c2/L06.json","data/c2/L07.json","data/c2/L08.json","data/c2/L09.json","data/c2/L10.json","data/c2/L11.json","data/c2/L12.json","data/c2/L13.json","data/curso.json","data/dic.json","data/vocab.json","iconos/icono-192.png","iconos/icono-512.png","iconos/icono.svg","index.html","js/app.js","js/sync.js","manifest.webmanifest"];
const CACHE = 'dk-sitio-' + VERSION;
const AUDIO = 'dk-audio';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('dk-sitio-') && k !== CACHE).map(k => caches.delete(k))))
    // Audios guardados antes de que llevaran ?v=: se borran para que se descargue la versión actual
    .then(() => caches.open(AUDIO)).then(c => c.keys().then(rs => Promise.all(rs.filter(r => !new URL(r.url).search).map(r => c.delete(r)))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => {
  if (e.data === 'version' && e.source) e.source.postMessage({ version: VERSION });
});

async function rango(resp, range) {
  const buf = await resp.arrayBuffer();
  const total = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range || '');
  let ini = 0, fin = total - 1;
  if (m) {
    if (m[1] === '' && m[2] !== '') ini = Math.max(0, total - Number(m[2]));
    else { ini = Number(m[1] || 0); if (m[2] !== '') fin = Math.min(total - 1, Number(m[2])); }
  }
  return new Response(buf.slice(ini, fin + 1), {
    status: 206,
    headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(fin - ini + 1), 'Content-Range': `bytes ${ini}-${fin}/${total}`, 'Accept-Ranges': 'bytes' }
  });
}

// Los audios se guardan con su ?v=<huella>; al guardar una versión nueva se borran las anteriores del mismo archivo.
async function limpiarAudio(cache, href) {
  const u = new URL(href);
  for (const r of await cache.keys()) { const x = new URL(r.url); if (x.pathname === u.pathname && x.href !== u.href) await cache.delete(r); }
}

async function audio(e) {
  const url = new URL(e.request.url);
  const cache = await caches.open(AUDIO);
  const guardado = await cache.match(url.href);
  if (guardado) {
    const r = e.request.headers.get('range');
    return r ? rango(guardado, r) : guardado;
  }
  // Primera vez: se escucha desde internet y, en paralelo, se guarda el archivo completo
  e.waitUntil(cache.add(url.href).then(() => limpiarAudio(cache, url.href)).catch(() => {}));
  return fetch(e.request);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.includes('/video/')) return; // los videos van directo a internet (no se guardan)
  if (url.pathname.includes('/audio/')) { e.respondWith(audio(e)); return; }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('./index.html', { ignoreSearch: true }).then(r => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
