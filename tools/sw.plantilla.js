// Service worker de Deutsch A1–C2 (lo genera tools/build.mjs: no editar docs/sw.js).
// - El sitio y las lecciones se guardan al instalar: funcionan sin internet.
// - Los videos no se guardan (pesan mucho): necesitan internet.
// - Los audios se guardan la primera vez que se escuchan o al descargar un nivel en Ajustes.
const VERSION = '__VERSION__';
const SHELL = [/*SHELL*/];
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
