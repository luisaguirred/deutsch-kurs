// Avance: se guarda en el navegador y, si se configura un token de GitHub con permiso
// «gist», se sincroniza con un Gist secreto para seguir en otro dispositivo.
(function () {
  'use strict';
  const CLAVE = 'dk-avance-v1';
  const CLAVE_SYNC = 'dk-sync';
  const DESC = 'Deutsch A1–C2 · avance (no borrar)';
  const ARCHIVO = 'avance.json';
  const API = 'https://api.github.com';

  const vacio = () => ({ v: 1, lessons: {}, drafts: {}, cards: {}, meta: {} });
  function cargar() {
    try { const s = JSON.parse(localStorage.getItem(CLAVE)); if (s && s.v === 1) return Object.assign(vacio(), s); } catch (e) {}
    return vacio();
  }
  let estado = cargar();
  let cfg = (() => { try { return JSON.parse(localStorage.getItem(CLAVE_SYNC)) || {}; } catch (e) { return {}; } })();
  const oyentes = new Set();
  let estadoSync = { fase: cfg.token ? 'ok' : 'apagado', msg: '', ultima: cfg.ultima || 0 };
  let temporizador = null, enCurso = null, pendiente = false;

  function avisar() { oyentes.forEach(f => { try { f(estadoSync); } catch (e) {} }); }
  function fase(f, msg) { estadoSync = { ...estadoSync, fase: f, msg: msg || '' }; avisar(); }
  function guardarCfg() { localStorage.setItem(CLAVE_SYNC, JSON.stringify(cfg)); }

  function guardarLocal() {
    try { localStorage.setItem(CLAVE, JSON.stringify(estado)); }
    catch (e) { console.warn('No se pudo guardar el avance', e); }
  }

  // ── Mezcla de dos copias del avance (este dispositivo y el Gist)
  // Cada registro lleva «t» (cuándo cambió). Gana el más reciente; la mejor
  // calificación y el número de intentos nunca bajan.
  function mezclarMapa(a, b, fn) {
    const r = {};
    for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
      const x = a && a[k], y = b && b[k];
      r[k] = !x ? y : !y ? x : fn ? fn(x, y) : ((y.t || 0) > (x.t || 0) ? y : x);
    }
    return r;
  }
  function mezclarLeccion(x, y) {
    const nuevo = (y.t || 0) > (x.t || 0) ? y : x;
    const hist = [...(x.h || []), ...(y.h || [])];
    const vistos = new Set();
    const h = hist.filter(e => { const k = e.at + ':' + e.s; if (vistos.has(k)) return false; vistos.add(k); return true; })
      .sort((p, q) => p.at - q.at).slice(-30);
    return { ...nuevo, best: Math.max(x.best || 0, y.best || 0), n: Math.max(x.n || 0, y.n || 0, h.length), h };
  }
  function mezclar(a, b) {
    return {
      v: 1,
      lessons: mezclarMapa(a.lessons, b.lessons, mezclarLeccion),
      drafts: mezclarMapa(a.drafts, b.drafts),
      cards: mezclarMapa(a.cards, b.cards),
      meta: mezclarMapa(a.meta, b.meta)
    };
  }
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // ── GitHub
  async function gh(ruta, opc = {}) {
    const r = await fetch(API + ruta, {
      ...opc, cache: 'no-store',
      headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
        ...(opc.body ? { 'Content-Type': 'application/json' } : {}) }
    });
    if (!r.ok) {
      const err = new Error(r.status === 401 ? 'El token no es válido o ya venció.' : r.status === 403 || r.status === 404 ? 'El token no tiene permiso «gist».' : 'GitHub respondió ' + r.status);
      err.status = r.status; throw err;
    }
    return { datos: r.status === 204 ? null : await r.json(), r };
  }
  async function buscarGist() {
    for (let pag = 1; pag <= 10; pag++) {
      const { datos } = await gh(`/gists?per_page=100&page=${pag}`);
      const g = datos.find(g => g.description === DESC && g.files && g.files[ARCHIVO]);
      if (g) return g.id;
      if (datos.length < 100) break;
    }
    return null;
  }
  async function leerRemoto() {
    const { datos } = await gh('/gists/' + cfg.gist);
    const f = datos.files && datos.files[ARCHIVO];
    if (!f) return vacio();
    const txt = f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
    try { const s = JSON.parse(txt); return s && s.v === 1 ? Object.assign(vacio(), s) : vacio(); } catch (e) { return vacio(); }
  }
  async function escribirRemoto(s) {
    await gh('/gists/' + cfg.gist, { method: 'PATCH', body: JSON.stringify({ files: { [ARCHIVO]: { content: JSON.stringify(s) } } }) });
  }

  async function sincronizar() {
    if (!cfg.token || !cfg.gist) return;
    if (enCurso) { pendiente = true; return enCurso; }
    enCurso = (async () => {
      fase('trabajando', 'Sincronizando…');
      try {
        const remoto = await leerRemoto();
        const local = cargar(); // por si otra pestaña guardó
        const m = mezclar(mezclar(estado, local), remoto);
        const cambioLocal = !igual(m, estado);
        estado = m; guardarLocal();
        if (!igual(m, remoto)) await escribirRemoto(m);
        cfg.ultima = Date.now(); guardarCfg();
        estadoSync.ultima = cfg.ultima;
        fase('ok', '');
        if (cambioLocal) document.dispatchEvent(new CustomEvent('avance-remoto'));
      } catch (e) {
        fase('error', e.message || 'Sin conexión');
      } finally {
        enCurso = null;
        if (pendiente) { pendiente = false; programar(500); }
      }
    })();
    return enCurso;
  }
  function programar(ms) {
    if (!cfg.token) return;
    clearTimeout(temporizador);
    temporizador = setTimeout(sincronizar, ms == null ? 2500 : ms);
  }

  async function conectar(token) {
    cfg = { token: token.trim() };
    try {
      const { r } = await gh('/user');
      const scopes = r.headers.get('x-oauth-scopes');
      if (scopes != null && scopes !== '' && !scopes.split(',').map(s => s.trim()).includes('gist')) throw new Error('El token no tiene el permiso «gist». Crea uno nuevo marcando solo «gist».');
      let id = await buscarGist();
      if (!id) {
        const { datos } = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: DESC, public: false, files: { [ARCHIVO]: { content: JSON.stringify(estado) } } }) });
        id = datos.id;
      }
      cfg.gist = id; guardarCfg();
      await sincronizar();
      return true;
    } catch (e) {
      cfg = {}; guardarCfg(); fase('apagado');
      throw e;
    }
  }
  function desconectar() { cfg = {}; localStorage.removeItem(CLAVE_SYNC); fase('apagado'); }

  document.addEventListener('visibilitychange', () => {
    if (!cfg.token) return;
    if (document.visibilityState === 'visible') programar(300);
    else { clearTimeout(temporizador); sincronizar(); }
  });
  window.addEventListener('online', () => programar(500));

  window.Avance = {
    get estado() { return estado; },
    guardar() { guardarLocal(); programar(); },
    reemplazar(s) { estado = Object.assign(vacio(), s); guardarLocal(); },
    borrarTodo() { estado = vacio(); guardarLocal(); },
    mezclarCon(s) { estado = mezclar(estado, Object.assign(vacio(), s)); guardarLocal(); programar(300); },
    sincronizar, conectar, desconectar,
    get conectado() { return !!(cfg.token && cfg.gist); },
    get gist() { return cfg.gist || null; },
    get sync() { return estadoSync; },
    alCambiarSync(f) { oyentes.add(f); f(estadoSync); }
  };
  if (cfg.token && cfg.gist) setTimeout(sincronizar, 200);
})();
