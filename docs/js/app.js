// Deutsch A1–C2 — aplicación (sin bibliotecas). Rutas con «#/…».
(function () {
  'use strict';
  const app = document.getElementById('app');
  const A = window.Avance;

  // ───────────────────────── utilidades
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const r2 = x => Math.round(x * 100) / 100;
  const fmt = x => (Math.round(x * 10) / 10).toLocaleString('es-MX', { maximumFractionDigits: 1 });
  const horas = min => { const h = min / 60; return h < 10 ? fmt(h) : String(Math.round(h)); };
  const hoyDia = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  const cache = {};
  async function json(url) {
    if (!cache[url]) cache[url] = fetch(url).then(r => { if (!r.ok) throw new Error(url + ' → ' + r.status); return r.json(); })
      .catch(e => { delete cache[url]; throw e; });
    return cache[url];
  }
  let avisoT;
  function aviso(msg, ms = 2800) {
    const el = document.getElementById('aviso');
    el.textContent = msg; el.hidden = false;
    clearTimeout(avisoT); avisoT = setTimeout(() => { el.hidden = true; }, ms);
  }
  function hace(ms) {
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return 'hace unos segundos';
    if (s < 3600) return `hace ${Math.round(s / 60)} min`;
    if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
    return new Date(ms).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  }
  const fecha = ms => new Date(ms).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  // Mezcla repetible (la misma en cada visita de un mismo intento)
  function azar(seed) {
    let a = seed >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const hashTxt = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  function orden(n, seed, id) {
    const rnd = azar(seed ^ hashTxt(id)), a = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const ICONO_VOZ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>';

  // ───────────────────────── voz del navegador (palabras sueltas)
  const hayVoz = 'speechSynthesis' in window;
  let vozDe = null;
  function elegirVoz() {
    if (!hayVoz) return;
    const vs = speechSynthesis.getVoices().filter(v => /^de(-|_|$)/i.test(v.lang));
    vozDe = vs.find(v => /de-DE/i.test(v.lang) && /google|natural|neural|online/i.test(v.name)) || vs.find(v => /de-DE/i.test(v.lang)) || vs[0] || null;
  }
  if (hayVoz) { elegirVoz(); speechSynthesis.addEventListener('voiceschanged', elegirVoz); }
  function hablar(txt) {
    if (!hayVoz) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = 'de-DE'; if (vozDe) u.voice = vozDe; u.rate = .9;
    speechSynthesis.speak(u);
  }
  const botonVoz = txt => hayVoz ? `<button class="decir" type="button" data-decir="${esc(txt)}" title="Escuchar" aria-label="Escuchar">${ICONO_VOZ}</button>` : '';

  // ───────────────────────── datos y avance
  let curso = null;
  const nivel = id => curso.levels.find(l => l.id === id);
  const todas = () => curso.levels.flatMap(l => l.lessons.map(x => ({ ...x, level: l.id })));
  const rec = key => A.estado.lessons[key];
  const borrador = key => { const d = A.estado.drafts[key]; return d && !d.cleared ? d : null; };
  const aprobada = x => (rec(x.key)?.best || 0) >= x.pass;
  function siguiente(level, n) {
    const ls = todas(); const i = ls.findIndex(x => x.level === level && x.n === n);
    return i >= 0 && i < ls.length - 1 ? ls[i + 1] : null;
  }
  const urlLec = x => x.practice ? `#/practica/${x.level}/${x.n}/${x.p}` : `#/leccion/${x.level}/${x.n}`;
  const nombreLec = x => x.practice ? `${x.level} · Lektion ${x.n} · Práctica ${x.p}` : x.test ? `${x.level} · Abschlusstest` : `${x.level} · Lektion ${x.n}`;
  // Prácticas de una lección como «info» de formulario
  const practicasDe = (level, x) => (x.forms || []).map(f => ({ ...f, level, n: x.n, practice: true, test: false }));
  // Video visto: se guarda como un registro más del avance (A1-05-V) para que se sincronice igual
  const vidKey = x => `${x.key}-V`;
  const videoVisto = x => !!x.video && (rec(vidKey(x))?.best || 0) >= 100;
  function marcarVideo(x) {
    if (videoVisto(x)) return;
    const ahora = Date.now();
    A.estado.lessons[vidKey(x)] = { best: 100, n: 1, h: [{ s: 100, at: ahora }], t: ahora }; A.guardar();
  }
  // Horas de estudio hechas: lecciones y prácticas aprobadas, videos vistos
  function minutosLec(level, x) {
    let m = aprobada({ ...x, level }) ? x.min || 0 : 0;
    if (videoVisto(x)) m += x.video.min;
    for (const f of practicasDe(level, x)) if (aprobada(f)) m += f.min;
    return m;
  }
  const minutosNivel = l => l.lessons.reduce((t, x) => t + minutosLec(l.id, x), 0);
  // Lo que sigue después de un formulario: la siguiente práctica de la misma lección, si no la siguiente lección
  function siguienteDe(info) {
    const l = nivel(info.level), x = l && l.lessons.find(y => y.n === info.n);
    const ps = x ? practicasDe(info.level, x) : [];
    if (!info.practice && ps.length) return ps[0];
    if (info.practice) { const i = ps.findIndex(f => f.key === info.key); if (i >= 0 && i < ps.length - 1) return ps[i + 1]; }
    return siguiente(info.level, info.n);
  }

  // ───────────────────────── componentes
  function audioHtml(src) {
    return `<div class="audio"><audio controls preload="none" src="${esc(src)}"></audio>
      <div class="vel">Velocidad: ${[.75, 1, 1.25].map(v => `<button type="button" data-vel="${v}" class="${v === 1 ? 'activo' : ''}">${v}×</button>`).join('')}</div></div>`;
  }
  function barra(p, bien) { return `<div class="barra-av${bien ? ' bien' : ''}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`; }

  // ───────────────────────── vistas
  function vistaInicio() {
    const ls = todas();
    const hechas = ls.filter(aprobada).length;
    const conNota = ls.filter(x => rec(x.key));
    const prom = conNota.length ? conNota.reduce((t, x) => t + rec(x.key).best, 0) / conNota.length : 0;
    const minTot = curso.levels.reduce((t, l) => t + minutosNivel(l), 0);
    const semana = semanaPlan();
    // Continuar: la última que abrió si no la ha aprobado; si no, la primera sin aprobar
    let cont = null;
    const ult = A.estado.meta.last;
    if (ult) { const x = ls.find(y => y.key === ult.key); if (x && (!aprobada(x) || borrador(x.key))) cont = x; }
    if (!cont) cont = ls.find(x => !aprobada(x)) || null;
    const cartas = cuentaTarjetas();
    app.innerHTML = `
      <div class="saludo"><h1>Hallo! Willkommen zurück.</h1>
        <p class="suave">Tu curso de alemán de A1 a C2, con la meta de llegar a B2–C1 en 2027: lecciones, un video corto por tema, prácticas con la explicación de cada error y las horas de estudio del Marco Común Europeo.</p></div>
      ${cont ? `<div class="tarjeta continuar">
        <div><div class="etiqueta">${borrador(cont.key) ? 'Continuar donde te quedaste' : rec(cont.key) ? 'Repasar y volver a intentar' : 'Siguiente lección'}</div>
          <h2>${esc(nombreLec(cont))}: ${esc(cont.title)}</h2>
          <div class="suave peq">${esc(cont.goals.slice(0, 2).join(' · '))}</div></div>
        <a class="btn prim" href="${urlLec(cont)}">${borrador(cont.key) ? 'Continuar' : 'Empezar'}</a></div>`
        : `<div class="tarjeta continuar"><div><div class="etiqueta">Curso terminado</div><h2>Herzlichen Glückwunsch! Aprobaste todo el curso.</h2></div></div>`}
      <div class="tarjeta resumen-num">
        <div><b>${hechas}<span class="suave peq"> / ${ls.length}</span></b><span class="suave peq">lecciones aprobadas</span></div>
        <div><b>${conNota.length ? fmt(prom) + ' %' : '—'}</b><span class="suave peq">promedio de tu mejor intento</span></div>
        <div><b>${horas(minTot)}<span class="suave peq"> h</span></b><span class="suave peq"><a href="#/horas">horas de estudio hechas</a></span></div>
        <div><b>${cartas.hoy}</b><span class="suave peq"><a href="#/tarjetas">tarjetas para hoy</a></span></div>
      </div>
      ${semana ? `<a class="tarjeta continuar plan-mini" href="#/plan" style="text-decoration:none;color:inherit">
        <div><div class="etiqueta">Plan 2027 · semana ${semana.n} de ${semana.total}</div>
          <h2>${semana.antes ? 'El plan empieza el ' + semana.inicio : `Esta semana: ${horas(semana.hecho)} de ${horas(semana.meta)} h`}</h2>
          <div class="suave peq">${esc(semana.resumen)}</div></div><span class="btn">Ver el plan</span></a>` : ''}
      <h2>Niveles</h2>
      <div class="niveles">${curso.levels.map(l => {
        const ok = l.lessons.filter(x => aprobada({ ...x, level: l.id })).length;
        const vistas = l.lessons.filter(x => rec(x.key));
        const p = vistas.length ? vistas.reduce((t, x) => t + rec(x.key).best, 0) / vistas.length : 0;
        return `<a class="tarjeta nivel" href="#/nivel/${l.id}">
          <div class="cab"><span class="cod">${l.id}</span><span class="nom">${esc(l.name)}</span></div>
          ${barra(ok / l.lessons.length * 100, ok === l.lessons.length)}
          <div class="suave peq">${ok} de ${l.lessons.length} lecciones aprobadas${vistas.length ? ` · promedio ${fmt(p)} %` : ''}</div>
          ${l.targetH ? `<div class="suave peq">${horas(minutosNivel(l))} de ~${l.targetH} h de estudio${l.lessons.some(x => x.forms && x.forms.length) ? '' : ' · prácticas en preparación'}</div>` : ''}</a>`;
      }).join('')}</div>
      ${A.conectado ? '' : `<div class="tarjeta"><p><b>Tu avance solo está en este dispositivo.</b> Para seguir en el celular o en otra computadora, conecta tu cuenta de GitHub en <a href="#/ajustes">Ajustes</a> (gratis, tarda un minuto).</p></div>`}
      <p class="suave peq">Aprobar: 80 % en cada lección, 70 % en cada práctica y 60 % en el examen final de cada nivel. Puedes repetir todo las veces que quieras. <a href="#/horas">Cómo se cuentan las horas</a>.</p>`;
  }

  function vistaNivel(id) {
    const l = nivel(id);
    if (!l) return vista404();
    app.innerHTML = `
      <div class="miga"><a href="#/">Inicio</a> › ${l.id}</div>
      <div class="entre"><h1>${l.id} · ${esc(l.name)}</h1><a class="btn chico" href="#/gramatica/${l.id}">Gramática de ${l.id}</a></div>
      ${l.targetH ? `<div class="tarjeta"><div class="entre"><b>${horas(minutosNivel(l))} de ~${l.targetH} h de estudio</b><span class="suave peq">Material del nivel: unas ${horas(l.min)} h · <a href="#/horas">cómo se cuentan</a></span></div>${barra(minutosNivel(l) / (l.targetH * 60) * 100, minutosNivel(l) >= l.targetH * 60 * .99)}
        <p class="suave peq" style="margin:8px 0 0">Orden sugerido en cada lección: video, lección y después sus prácticas.</p></div>` : ''}
      <div class="tarjeta"><ul class="lecciones">${l.lessons.map(x0 => {
        const x = { ...x0, level: l.id }, r = rec(x.key), b = borrador(x.key);
        const cls = !r ? '' : r.best >= x.pass ? 'ok' : 'medio';
        const ps = practicasDe(l.id, x);
        const extras = x.video || ps.length ? `<div class="extras">${x.video ? `<a class="chip${videoVisto(x) ? ' bien' : ''}" href="#/video/${l.id}/${x.n}">Video · ${Math.max(1, Math.round(x.video.seg / 60))} min${videoVisto(x) ? ' · visto' : ''}</a>` : ''}${ps.map(f => {
          const rf = rec(f.key), bf = borrador(f.key);
          return `<a class="chip${rf ? (rf.best >= f.pass ? ' bien' : ' medio') : ''}" href="${urlLec(f)}" title="${esc(f.title)}">Práctica ${f.p}${rf ? ' · ' + fmt(rf.best) + ' %' : bf ? ' · en curso' : ''}</a>`;
        }).join('')}</div>` : '';
        return `<li><a href="${urlLec(x)}">
          <span class="num ${cls}">${x.test ? 'T' : x.n}</span>
          <span><span class="ti">${esc(x.test ? 'Abschlusstest' : x.title)}</span>
            <span class="sub">${x.test ? `Examen final del nivel · aprueba con ${x.pass} %` : esc(x.gram.slice(0, 2).join(' · '))}${b ? ' · <span class="chip">en curso</span>' : ''}</span></span>
          <span class="nota">${r ? `${fmt(r.best)} %<small>${r.n} ${r.n === 1 ? 'intento' : 'intentos'}</small>` : '<small>sin empezar</small>'}</span>
        </a>${extras}</li>`;
      }).join('')}</ul></div>`;
  }

  function vista404() { app.innerHTML = `<div class="tarjeta"><h2>No encontré esa página</h2><p><a href="#/">Volver al inicio</a></p></div>`; }

  // ───────────────────────── lección (formulario)
  const corto = s => s.short || CORTO[s.kind];
  const CORTO = { intro: 'Inicio', vocab: 'Wortschatz', dialog: 'Dialog', gram: 'Grammatik', ueb: 'Übungen', lesen: 'Lesen', hoer: 'Hören', schreiben: 'Schreiben' };
  let lec = null; // {info, L, d (respuestas), modo, sec}

  function calificar(q, a) {
    if (q.type === 'text') return null;
    if (a == null) return 0;
    if (q.type === 'radio') return a === q.correct ? 1 : 0;
    if (q.type === 'tf') return a === q.correct ? 1 : 0;
    if (q.type === 'check') {
      const ok = new Set(q.correct), sel = Array.isArray(a) ? a : [];
      const buenas = sel.filter(i => ok.has(i)).length, malas = sel.length - buenas;
      return Math.max(0, (buenas - malas) / ok.size);
    }
    if (q.type === 'match') return q.pairs.filter((_, i) => a[i] === i).length / q.pairs.length;
    return 0;
  }
  const contestada = (q, a) => q.type === 'text' ? true : q.type === 'check' ? Array.isArray(a) && a.length > 0
    : q.type === 'match' ? !!a && q.pairs.every((_, i) => a[i] != null) : a != null;
  const preguntas = L => L.sections.flatMap(s => s.questions);
  function puntaje(L, resp) {
    let tot = 0; const porSec = [];
    for (const s of L.sections) {
      const qs = s.questions.filter(q => q.points > 0);
      if (!qs.length) continue;
      const g = qs.reduce((t, q) => t + q.points * calificar(q, resp[q.id]), 0);
      porSec.push({ titulo: s.title, gan: g, max: qs.reduce((t, q) => t + q.points, 0) });
      tot += g;
    }
    return { total: r2(tot), porSec };
  }

  async function vistaLeccion(level, n, p) {
    const l = nivel(level); const info0 = l && l.lessons.find(x => x.n === Number(n));
    if (!info0) return vista404();
    let info = { ...info0, level };
    if (p != null) { info = practicasDe(level, info0).find(f => f.p === Number(p)); if (!info) return vista404(); }
    const hash = location.hash;
    app.innerHTML = `<p class="cargando">Cargando la ${info.practice ? 'práctica' : 'lección'}…</p>`;
    let L;
    try { L = await json(`data/${level.toLowerCase()}/${info.practice ? info.key : 'L' + pad(info.n)}.json`); }
    catch (e) { app.innerHTML = `<div class="tarjeta"><h2>No se pudo abrir</h2><p>Revisa tu conexión. Lo que ya abriste funciona sin internet.</p></div>`; return; }
    if (location.hash !== hash) return; // cambió de página mientras cargaba
    A.estado.meta.last = { key: info.key, t: Date.now() }; A.guardar();
    const b = borrador(info.key), r = rec(info.key);
    if (b) lec = { info, L, d: b, modo: 'responder', sec: Math.min(b.sec || 0, L.sections.length - 1) };
    else if (r && r.ult) lec = { info, L, d: { seed: r.ult.seed, a: r.ult.a }, modo: 'resultado', sec: 0 };
    else lec = { info, L, d: nuevoIntento(), modo: 'responder', sec: 0 };
    pintarLeccion();
  }
  const nuevoIntento = () => ({ seed: (Math.random() * 2 ** 31) | 0, a: {}, sec: 0 });
  function guardarBorrador() {
    if (lec.modo !== 'responder') return;
    lec.d.sec = lec.sec; lec.d.t = Date.now();
    A.estado.drafts[lec.info.key] = lec.d; A.guardar();
  }

  function pintarLeccion(arriba = true) {
    const { info, L, modo } = lec;
    const r = rec(info.key);
    const pasos = L.sections.map((s, i) => {
      const qs = s.questions.filter(q => q.points > 0);
      const c = qs.filter(q => contestada(q, lec.d.a[q.id])).length;
      return `<button type="button" data-paso="${i}" class="${modo !== 'resultado' && i === lec.sec ? 'activo' : ''}${qs.length && c === qs.length && modo === 'responder' ? ' completa' : ''}">${i + 1}. ${corto(s)}${qs.length && modo === 'responder' ? `<span class="cuenta">${c}/${qs.length}</span>` : ''}</button>`;
    }).join('') + (r && r.ult && modo !== 'responder' ? `<button type="button" data-paso="res" class="${modo === 'resultado' ? 'activo' : ''}">Resultado</button>` : '');
    let cuerpo;
    if (modo === 'resultado') cuerpo = htmlResultado();
    else cuerpo = htmlSeccion(L.sections[lec.sec]) + htmlNav();
    app.innerHTML = `
      <div class="miga"><a href="#/">Inicio</a> › <a href="#/nivel/${info.level}">${info.level}</a> › ${info.practice ? `<a href="#/leccion/${info.level}/${info.n}">Lektion ${info.n}</a> › Práctica ${info.p}` : info.test ? 'Abschlusstest' : 'Lektion ' + info.n}</div>
      <div class="lec-cab entre"><div><h1>${esc(info.test ? `Abschlusstest ${info.level}` : info.title)}</h1>
        <div class="suave peq">${esc(nombreLec(info))}${r ? ` · mejor: <b>${fmt(r.best)} %</b> · ${r.n} ${r.n === 1 ? 'intento' : 'intentos'}` : ''}${modo === 'revision' ? ' · <span class="chip">Revisando tu último intento</span>' : ''}</div></div>
        ${modo !== 'responder' ? `<button type="button" class="btn chico" data-acc="reintentar">Intentar de nuevo</button>` : ''}</div>
      <nav class="pasos" aria-label="Secciones">${pasos}</nav>
      <div id="cuerpo">${cuerpo}</div>`;
    if (arriba) window.scrollTo({ top: 0 });
  }

  function htmlSeccion(s) {
    const rev = lec.modo === 'revision';
    let h = `<section class="tarjeta seccion-cab"><h2>${esc(s.title)}</h2>`;
    if (s.kind === 'intro') {
      h += (s.story ? `<div class="historia">${s.story}</div>` : '') +
        (lec.info.video && !lec.info.practice ? `<div class="video-lec"><p><b>Video del tema</b> <span class="suave peq">(${Math.max(1, Math.round(lec.info.video.seg / 60))} min, míralo antes de la lección)</span></p>${videoHtml(lec.info)}</div>` : '') +
        `<p><b>${s.goalsTitle || (lec.info.test ? 'Partes del examen' : 'En esta lección aprenderás a:')}</b></p><ul class="objetivos">${s.goals.map(g => `<li>${g}</li>`).join('')}</ul>` +
        (s.note ? `<p class="suave peq">${s.note}</p>` : '') +
        `<p class="suave peq">Las secciones están arriba: puedes moverte entre ellas cuando quieras. Tus respuestas se guardan solas.</p>`;
    } else if (s.kind === 'vocab') {
      h += `<p>${s.intro}</p>${audioHtml(s.audio)}
        <div class="leyenda"><span class="art-der">der</span> masculino <span class="art-die">die</span> femenino <span class="art-das">das</span> neutro <span class="art-pl">die</span> plural</div>
        <table class="vocab"><tbody>${s.items.map(it => `<tr><td>${it.de}</td><td>${esc(it.es)}</td><td class="hablar">${botonVoz(it.say)}</td></tr>`).join('')}</tbody></table>`;
    } else if (s.kind === 'dialog') {
      const hayTrad = s.lines.some(x => x.showEs);
      h += `<p>${s.intro}</p>${s.glossHint ? '<p class="suave peq">Toca las palabras subrayadas para ver su significado.</p>' : ''}${audioHtml(s.audio)}
        ${hayTrad ? '<label class="opcion" style="padding-left:0"><input type="checkbox" id="ver-trad" checked> Mostrar la traducción</label>' : ''}
        <div class="dialogo">${s.lines.map(x => `<div class="linea"><span class="quien">${esc(x.s)}:</span>${x.t}${x.showEs ? `<span class="trad">${esc(x.es)}</span>` : ''}</div>`).join('')}</div>`;
    } else if (s.kind === 'gram') {
      h += `<div class="gram">${s.html}</div>`;
    } else if (s.kind === 'ueb') {
      h += `<p>${s.intro}</p>`;
    } else if (s.kind === 'lesen') {
      h += `<p>${s.intro}</p><div class="lectura${s.compact ? ' compacto' : ''}">${s.paras.map(p => p === '' ? '<br>' : `<p>${p}</p>`).join('')}</div>`;
    } else if (s.kind === 'hoer') {
      h += `<p>${s.intro}</p>${s.audio ? audioHtml(s.audio) : '<p class="suave peq">El audio de esta práctica todavía no está listo: lee la transcripción.</p>'}
        <details class="transcripcion"${rev ? ' open' : ''}><summary>${rev ? 'Transcripción' : 'Ver la transcripción (mejor después de contestar)'}</summary>
        <div class="dialogo">${s.transcript.map(x => `<div class="linea"><span class="quien">${esc(x.s)}:</span>${esc(x.t)}</div>`).join('')}</div></details>`;
    } else if (s.kind === 'schreiben') {
      h += `${s.intro ? `<p>${s.intro}</p>` : ''}<p class="suave peq">${s.nota || 'Esta parte no se califica: escribe con calma y revisa tu texto con la gramática del nivel.'}</p>`;
    }
    if (s.html) h += s.html;
    h += '</section>';
    h += s.questions.map((q, i) => htmlPregunta(q, i)).join('');
    return h;
  }

  function htmlPregunta(q, i) {
    const a = lec.d.a[q.id], rev = lec.modo === 'revision', dis = rev ? ' disabled' : '';
    const nombre = `r-${q.id}`;
    let cuerpo = '', fr = null;
    if (rev) fr = calificar(q, a);
    const ptsTxt = q.points > 0 ? `${String(q.points)} ${q.points === 1 ? 'punto' : 'puntos'}` : 'sin puntos';
    if (q.type === 'radio' || q.type === 'check') {
      const tipo = q.type === 'radio' ? 'radio' : 'checkbox';
      const ok = q.type === 'radio' ? new Set([q.correct]) : new Set(q.correct);
      const sel = q.type === 'radio' ? new Set(a == null ? [] : [a]) : new Set(Array.isArray(a) ? a : []);
      cuerpo = orden(q.options.length, lec.d.seed, q.id).map(j => {
        let cls = '';
        if (rev) cls = ok.has(j) && sel.has(j) ? 'correcta' : sel.has(j) ? 'incorrecta' : ok.has(j) ? (q.type === 'check' ? 'faltó' : 'correcta') : '';
        return `<label class="opcion ${cls}"><input type="${tipo}" name="${nombre}" data-q="${q.id}" value="${j}"${sel.has(j) ? ' checked' : ''}${dis}><span>${q.options[j]}</span></label>`;
      }).join('');
    } else if (q.type === 'tf') {
      const op = lec.info.level === 'A1' ? ['Verdadero', 'Falso'] : ['Richtig', 'Falsch'];
      cuerpo = [true, false].map((v, k) => {
        let cls = '';
        if (rev) cls = v === q.correct ? 'correcta' : a === v ? 'incorrecta' : '';
        return `<label class="opcion ${cls}"><input type="radio" name="${nombre}" data-q="${q.id}" value="${v}"${a === v ? ' checked' : ''}${dis}><span>${op[k]}</span></label>`;
      }).join('');
    } else if (q.type === 'match') {
      const ord = orden(q.pairs.length, lec.d.seed, q.id);
      const izq = orden(q.pairs.length, lec.d.seed + 7, q.id);
      cuerpo = `<div class="unir">${izq.map(i => {
        const v = a && a[i] != null ? a[i] : '';
        const cls = rev ? (v === i ? 'correcta' : 'incorrecta') : '';
        return `<div class="izq">${q.pairs[i][0]}</div>
          <select data-q="${q.id}" data-i="${i}" class="${cls}"${dis}><option value="">— elige —</option>${ord.map(j => `<option value="${j}"${v === j ? ' selected' : ''}>${q.pairs[j][1].replace(/<[^>]+>/g, '')}</option>`).join('')}</select>
          ${rev && v !== i ? `<div class="sol">Correcta: ${q.pairs[i][1]}</div>` : ''}`;
      }).join('')}</div>`;
    } else if (q.type === 'text') {
      cuerpo = `<textarea data-q="${q.id}" placeholder="Schreib hier…"${dis}>${esc(a || '')}</textarea>`;
    }
    let retro = '';
    if (rev && fr != null) {
      const g = r2(q.points * fr);
      retro = fr === 1 ? `<div class="retro bien">Correcto · ${String(g)} de ${String(q.points)}</div>`
        : fr === 0 ? `<div class="retro mal">${contestada(q, a) ? 'Incorrecto' : 'Sin contestar'} · 0 de ${String(q.points)}</div>`
          : `<div class="retro medio">Parcialmente correcto · ${String(g)} de ${String(q.points)}</div>`;
      if (fr < 1 && q.exp) retro += `<div class="explica"><b>¿Por qué?</b> ${q.exp}</div>`;
    }
    const clsRev = rev && fr != null ? ` revisada ${fr === 1 ? 'bien' : fr === 0 ? 'mal' : 'medio'}` : '';
    return `<div class="preg${clsRev}" id="p-${q.id}"><div class="enun"><span class="t">${q.label}</span><span class="pts">${ptsTxt}</span></div>
      ${q.type === 'check' && !rev ? '<div class="suave peq" style="margin:-4px 0 6px">Puedes elegir varias.</div>' : ''}${cuerpo}${retro}</div>`;
  }

  function htmlNav() {
    const { L, modo } = lec, i = lec.sec, ult = i === L.sections.length - 1;
    const ant = i > 0 ? `<button type="button" class="btn" data-ir="${i - 1}">← ${esc(corto(L.sections[i - 1]))}</button>` : '<span></span>';
    let sig;
    if (!ult) sig = `<button type="button" class="btn prim" data-ir="${i + 1}">${esc(corto(L.sections[i + 1]))} →</button>`;
    else if (modo === 'responder') sig = `<button type="button" class="btn prim" data-acc="enviar">Enviar respuestas</button>`;
    else sig = `<button type="button" class="btn prim" data-paso="res">Ver resultado</button>`;
    return `<div class="nav-sec">${ant}${sig}</div><div id="faltan"></div>`;
  }

  function htmlResultado() {
    const { info, L } = lec, r = rec(info.key), u = r.ult;
    const p = puntaje(L, u.a), ok = u.s >= info.pass;
    const sig = siguienteDe(info);
    return `<div class="tarjeta resultado">
        <div class="suave">Tu calificación</div>
        <div class="calif ${ok ? 'bien' : 'mal'}">${fmt(u.s)} %</div>
        <p>${ok ? esc(L.completion) : `Te faltó para el ${info.pass} %. Revisa tus respuestas: cada error trae su explicación. Repasa la gramática y vuelve a intentarlo.`}</p>
        <div class="fila" style="justify-content:center">
          <button type="button" class="btn" data-acc="revisar">Revisar mis respuestas</button>
          <button type="button" class="btn${ok ? '' : ' prim'}" data-acc="reintentar">Intentar de nuevo</button>
          ${ok && sig ? `<a class="btn prim" href="${urlLec(sig)}">Siguiente: ${esc(nombreLec(sig))} →</a>` : ''}
        </div>
        <table class="desglose"><tbody>${p.porSec.map(x => `<tr><td>${esc(x.titulo)}</td><td>${fmt(x.gan)} / ${fmt(x.max)}</td></tr>`).join('')}
          <tr><td><b>Total</b></td><td>${fmt(p.total)} / 100</td></tr></tbody></table>
        <p class="historial">Mejor calificación: ${fmt(r.best)} % · Intentos: ${r.n}${r.h && r.h.length > 1 ? ' · Anteriores: ' + r.h.slice(-8).reverse().map(e => `${fmt(e.s)} % (${fecha(e.at)})`).join(', ') : ''}</p>
      </div>`;
  }

  function enviar(forzar) {
    const { L, info } = lec;
    const faltan = preguntas(L).filter(q => q.points > 0 && !contestada(q, lec.d.a[q.id]));
    if (faltan.length && !forzar) {
      const sec = L.sections.findIndex(s => s.questions.includes(faltan[0]));
      document.getElementById('faltan').innerHTML = `<div class="faltan"><p><b>Te ${faltan.length === 1 ? 'falta 1 pregunta' : `faltan ${faltan.length} preguntas`} por contestar.</b> Las que dejes en blanco cuentan como incorrectas.</p>
        <div class="fila"><button type="button" class="btn" data-acc="ir-falta" data-sec="${sec}" data-q="${faltan[0].id}">Ir a la primera sin contestar</button>
        <button type="button" class="btn prim" data-acc="enviar-ya">Enviar de todos modos</button></div></div>`;
      document.getElementById('faltan').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const { total } = puntaje(L, lec.d.a);
    const ahora = Date.now();
    const r = Object.assign({ best: 0, n: 0, h: [] }, rec(info.key));
    r.best = Math.max(r.best, total); r.n = (r.n || 0) + 1;
    r.h = [...(r.h || []), { s: total, at: ahora }].slice(-30);
    r.ult = { seed: lec.d.seed, a: lec.d.a, s: total, at: ahora };
    r.t = ahora;
    A.estado.lessons[info.key] = r;
    A.estado.drafts[info.key] = { cleared: true, t: ahora };
    A.guardar();
    lec.modo = 'resultado';
    pintarLeccion();
  }

  // ───────────────────────── videos
  function videoHtml(x) {
    return `<video class="video" controls preload="metadata" playsinline data-vid="${esc(x.level)}/${x.n}" src="${esc(x.video.src)}"${x.video.poster ? ` poster="${esc(x.video.poster)}"` : ''}></video>`;
  }
  function vistaVideo(level, n) {
    const l = nivel(level), x0 = l && l.lessons.find(y => y.n === Number(n));
    if (!x0 || !x0.video) return vista404();
    const x = { ...x0, level };
    app.innerHTML = `
      <div class="miga"><a href="#/">Inicio</a> › <a href="#/nivel/${level}">${level}</a> › Lektion ${x.n} › Video</div>
      <div class="entre"><div><h1>${esc(x.title)}</h1><div class="suave peq">${level} · Lektion ${x.n} · video de ${Math.max(1, Math.round(x.video.seg / 60))} min${videoVisto(x) ? ' · <span class="chip bien">visto</span>' : ''}</div></div>
        <a class="btn prim" href="${urlLec(x)}">Ir a la lección →</a></div>
      <div class="tarjeta">${videoHtml(x)}
        <p class="suave peq">Pausa el video y repite en voz alta cada ejemplo en alemán. Cuenta como visto cuando llegas al final${videoVisto(x) ? '' : ` o con el botón: <button type="button" class="btn chico" data-acc="visto" data-l="${level}" data-n="${x.n}">Marcar como visto</button>`}.</p></div>`;
  }

  // ───────────────────────── horas de estudio
  function vistaHoras() {
    const M = curso.model, ls = curso.levels.filter(l => l.targetH);
    const sum = f => ls.reduce((t, l) => t + f(l), 0);
    const lista = o => Object.entries(o).map(([k, v]) => `${v} (${k})`).join(', ');
    app.innerHTML = `
      <div class="miga"><a href="#/">Inicio</a> › Horas de estudio</div>
      <h1>Horas de estudio</h1>
      <p class="suave">El Marco Común Europeo (MCER) no fija horas, pero los institutos de idiomas (Goethe-Institut, Cambridge) calculan las <b>horas de aprendizaje guiado</b> que suele necesitar una persona: unas 100 para A1, 200 para A2, 400 para B1, 600 para B2 y 800 para C1, contadas desde cero. El curso tiene material para cubrir esas horas en cada nivel.</p>
      <div class="tarjeta"><table class="desglose horas"><thead><tr><th>Nivel</th><th>Meta (este nivel)</th><th>Material del curso</th><th>Has hecho</th></tr></thead><tbody>
        ${ls.map(l => `<tr><td><a href="#/nivel/${l.id}">${l.id}</a></td><td>~${l.targetH} h</td><td>${horas(l.min)} h${l.lessons.some(x => x.forms && x.forms.length) ? '' : ' <span class="suave peq">(prácticas en preparación)</span>'}</td><td>${horas(minutosNivel(l))} h</td></tr>`).join('')}
        <tr><td><b>Total</b></td><td>~${sum(l => l.targetH)} h</td><td>${horas(sum(l => l.min))} h</td><td>${horas(sum(minutosNivel))} h</td></tr>
      </tbody></table></div>
      <div class="tarjeta"><h2>Cómo se calcula el tiempo de cada actividad</h2>
        <ul>
          <li><b>Lectura:</b> cada texto se lee dos veces, a ${lista(M.WPM)} palabras por minuto.</li>
          <li><b>Audio:</b> cada audio se escucha tres veces (${M.SPEECH_WPM} palabras por minuto).</li>
          <li><b>Preguntas:</b> ${M.ITEM_MIN.A1} minutos por pregunta en A1–A2 y ${M.ITEM_MIN.B1} en B1–C1, incluida la lectura de la explicación de tus errores (unir columnas cuenta doble).</li>
          <li><b>Vocabulario:</b> 45 segundos por palabra nueva (leerla, escucharla y repetirla).</li>
          <li><b>Escritura:</b> ${lista(M.WRITE_WPM)} palabras por minuto, más 15 minutos para planear y revisar.</li>
          <li><b>Expresión oral:</b> ${M.SPEAK_MIN} minutos por tarea (prepararte, grabarte, escucharte y repetir).</li>
          <li><b>Videos:</b> ${M.VIDEO_X} veces su duración (verlo, pausar y repetir los ejemplos).</li>
        </ul>
        <p class="suave peq">Una actividad cuenta en tus horas cuando la apruebas (80 % las lecciones, 70 % las prácticas) o, en los videos, cuando llegas al final. La escritura y la expresión oral no se califican solas: hazlas completas para aprender de verdad.</p></div>`;
  }

  // ───────────────────────── plan 2027 (52 semanas, de A1 a C1)
  const INICIO_PLAN = new Date(2027, 0, 4); // lunes 4 de enero de 2027
  const SEMANAS = 52;
  let _plan = null;
  function plan() {
    if (_plan) return _plan;
    const ls = curso.levels.filter(l => l.targetH), meta = ls.reduce((t, l) => t + l.targetH, 0);
    const semanas = Array.from({ length: SEMANAS }, (_, i) => ({ n: i + 1, items: [], nivel: '' }));
    let acum = 0;
    for (const l of ls) {
      const s0 = Math.round(acum / meta * SEMANAS), s1 = Math.max(s0 + 1, Math.round((acum + l.targetH) / meta * SEMANAS));
      acum += l.targetH;
      const items = [];
      for (const x0 of l.lessons) {
        const x = { ...x0, level: l.id };
        if (x.video) items.push({ t: 'video', x, min: x.video.min, url: `#/video/${l.id}/${x.n}`, nom: `Video · Lektion ${x.n}` });
        items.push({ t: 'lec', x, min: x.min || 90, url: urlLec(x), nom: x.test ? `Abschlusstest ${l.id}` : `Lektion ${x.n}: ${x.title}` });
        for (const f of practicasDe(l.id, x)) items.push({ t: 'prac', x: f, min: f.min, url: urlLec(f), nom: `Práctica ${x.n}.${f.p}: ${f.title}` });
      }
      const tot = items.reduce((t, it) => t + it.min, 0) || 1;
      let c = 0;
      for (const it of items) {
        const k = Math.min(s1 - 1, s0 + Math.floor((c + it.min / 2) / tot * (s1 - s0)));
        semanas[k].items.push(it); c += it.min;
      }
      for (let k = s0; k < s1; k++) { semanas[k].nivel = l.id; semanas[k].metaH = l.targetH / (s1 - s0); }
    }
    return (_plan = semanas);
  }
  const hechoItem = it => it.t === 'video' ? videoVisto(it.x) : aprobada(it.x);
  const fechaCorta = d => d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  const lunes = n => new Date(INICIO_PLAN.getTime() + (n - 1) * 7 * 86400000);
  function semanaActual() {
    const d = Math.floor((Date.now() - INICIO_PLAN.getTime()) / (7 * 86400000));
    return { antes: d < 0, n: Math.max(1, Math.min(SEMANAS, d + 1)) };
  }
  function semanaPlan() {
    if (!curso.levels.some(l => l.targetH)) return null;
    const { antes, n } = semanaActual(), w = plan()[n - 1];
    const pend = w.items.filter(it => !hechoItem(it));
    return { n, total: SEMANAS, antes, inicio: fechaCorta(INICIO_PLAN) + ' de 2027',
      hecho: w.items.filter(hechoItem).reduce((t, it) => t + it.min, 0), meta: w.items.reduce((t, it) => t + it.min, 0),
      resumen: antes ? 'Mientras tanto puedes adelantar la semana 1.' : pend.length ? 'Pendiente: ' + pend.slice(0, 3).map(it => it.nom).join(' · ') + (pend.length > 3 ? ` y ${pend.length - 3} más` : '') : 'Semana completa. Puedes adelantar la siguiente.' };
  }
  function vistaPlan() {
    const P = plan(), act = semanaActual();
    const totMin = P.reduce((t, w) => t + w.items.reduce((a, it) => a + it.min, 0), 0);
    const meta = curso.levels.filter(l => l.targetH).reduce((t, l) => t + l.targetH, 0);
    app.innerHTML = `
      <div class="miga"><a href="#/">Inicio</a> › Plan 2027</div>
      <h1>Plan 2027: de A1 a B2–C1</h1>
      <p class="suave">${SEMANAS} semanas desde el ${fechaCorta(INICIO_PLAN)} de 2027, unas ${fmt(meta / SEMANAS)} h por semana (unas 2 h diarias) para llegar a las ~${meta} h que pide C1. Cada nivel ocupa las semanas que corresponden a sus horas. Si vas adelantado, sigue con la semana siguiente; si te atrasas, no saltes: el orden importa.</p>
      ${totMin < meta * 60 * .95 ? `<div class="tarjeta"><p class="suave peq" style="margin:0">Por ahora el curso tiene ${horas(totMin)} h de material; las prácticas y los videos de A2 a C1 se irán agregando nivel por nivel, y las semanas se llenarán solas.</p></div>` : ''}
      ${P.map(w => {
        const hechos = w.items.filter(hechoItem).length, min = w.items.reduce((t, it) => t + it.min, 0);
        const esta = !act.antes && w.n === act.n;
        return `<div class="tarjeta semana${esta ? ' actual' : ''}" id="sem-${w.n}">
          <div class="entre"><h2 style="margin:0">Semana ${w.n} <span class="chip">${w.nivel}</span>${esta ? ' <span class="chip bien">esta semana</span>' : ''}</h2>
            <span class="suave peq">${fechaCorta(lunes(w.n))} – ${fechaCorta(new Date(lunes(w.n).getTime() + 6 * 86400000))} · ${w.items.length ? `${hechos} de ${w.items.length} · ${horas(min)} h` : 'repaso libre'}</span></div>
          ${w.items.length ? `<ul class="plan-items">${w.items.map(it => `<li class="${hechoItem(it) ? 'hecho' : ''}"><a href="${it.url}">${esc(it.nom)}</a> <span class="suave peq">${Math.round(it.min)} min</span></li>`).join('')}</ul>`
            : `<p class="suave peq" style="margin:6px 0 0">Material en preparación. Repasa con las <a href="#/tarjetas">tarjetas</a> y la <a href="#/gramatica/${w.nivel}">gramática de ${w.nivel}</a>.</p>`}
        </div>`;
      }).join('')}`;
    if (!act.antes) setTimeout(() => document.getElementById('sem-' + act.n)?.scrollIntoView({ block: 'start' }), 0);
  }

  // ───────────────────────── gramática
  function vistaGramaticaIndice(filtro) {
    const niveles = filtro ? curso.levels.filter(l => l.id === filtro) : curso.levels;
    if (!niveles.length) return vista404();
    app.innerHTML = `
      <div class="miga"><a href="#/">Inicio</a> › ${filtro ? `<a href="#/gramatica">Gramática</a> › ${filtro}` : 'Gramática'}</div>
      <h1>Gramática${filtro ? ' · ' + filtro : ''}</h1>
      <p class="suave">Todas las explicaciones de gramática del curso, para leerlas cuando quieras sin hacer la lección.</p>
      ${!filtro ? `<div class="fila" style="margin-bottom:14px">${curso.levels.map(l => `<a class="btn chico" href="#/gramatica/${l.id}">${l.id}</a>`).join('')}</div>` : ''}
      ${niveles.map(l => `<div class="tarjeta"><h2>${l.id} · ${esc(l.name)}</h2><ul class="lecciones">${l.lessons.filter(x => x.hasGram).map(x => `
        <li><a href="#/gramatica/${l.id}/${x.n}"><span class="num">${x.n}</span><span><span class="ti">${esc(x.title)}</span>
        <span class="sub">${esc(x.gram.join(' · '))}</span></span></a></li>`).join('')}</ul></div>`).join('')}`;
  }
  async function vistaGramatica(level, n) {
    const l = nivel(level); const x = l && l.lessons.find(y => y.n === Number(n) && y.hasGram);
    if (!x) return vista404();
    app.innerHTML = '<p class="cargando">Cargando…</p>';
    let L;
    try { L = await json(`data/${level.toLowerCase()}/L${pad(x.n)}.json`); }
    catch (e) { app.innerHTML = '<div class="tarjeta"><h2>No se pudo abrir</h2><p>Revisa tu conexión.</p></div>'; return; }
    if (location.hash !== `#/gramatica/${level}/${n}`) return;
    const s = L.sections.find(s => s.kind === 'gram');
    const conGram = l.lessons.filter(y => y.hasGram), i = conGram.indexOf(x);
    const ant = conGram[i - 1], sig = conGram[i + 1];
    app.innerHTML = `
      <div class="miga"><a href="#/">Inicio</a> › <a href="#/gramatica">Gramática</a> › <a href="#/gramatica/${level}">${level}</a> › Lektion ${x.n}</div>
      <div class="entre"><div><h1>${esc(x.title)}</h1><div class="suave peq">${level} · Lektion ${x.n} · Grammatik</div></div>
        <a class="btn chico" href="#/leccion/${level}/${x.n}">Abrir la lección</a></div>
      <div class="tarjeta seccion-cab"><div class="gram">${s.html}</div></div>
      ${s.questions.length ? `<p class="suave peq">Esta gramática tiene ${s.questions.length} preguntas de práctica dentro de la lección, además de la sección de Übungen.</p>` : ''}
      <div class="nav-sec">${ant ? `<a class="btn" href="#/gramatica/${level}/${ant.n}">← Lektion ${ant.n}</a>` : '<span></span>'}
        ${sig ? `<a class="btn" href="#/gramatica/${level}/${sig.n}">Lektion ${sig.n} →</a>` : ''}</div>`;
    window.scrollTo({ top: 0 });
  }

  // ───────────────────────── tarjetas de vocabulario (repetición espaciada)
  const INTERVALOS = [0, 1, 3, 7, 14, 30, 60, 120]; // días según la caja
  const NUEVAS = 15;
  let vocab = null, sesion = null;
  const prefT = () => { try { return Object.assign({ niveles: ['A1'], dir: 'de-es' }, JSON.parse(localStorage.getItem('dk-tarjetas'))); } catch (e) { return { niveles: ['A1'], dir: 'de-es' }; } };
  function cuentaTarjetas() {
    if (!vocab) return { hoy: '…' };
    const pf = prefT(), hoy = hoyDia(), c = A.estado.cards;
    const sel = vocab.filter(v => pf.niveles.includes(v.l));
    const venc = sel.filter(v => c[v.id] && c[v.id].d <= hoy).length;
    const nuevas = Math.min(NUEVAS, sel.filter(v => !c[v.id]).length);
    return { hoy: venc + nuevas, venc, nuevas, sabidas: sel.filter(v => c[v.id] && c[v.id].b >= 3).length, total: sel.length, vistas: sel.filter(v => c[v.id]).length };
  }
  function armarSesion() {
    const pf = prefT(), hoy = hoyDia(), c = A.estado.cards;
    const sel = vocab.filter(v => pf.niveles.includes(v.l));
    const venc = sel.filter(v => c[v.id] && c[v.id].d <= hoy).sort((a, b) => c[a.id].d - c[b.id].d);
    const nuevas = sel.filter(v => !c[v.id]).slice(0, NUEVAS);
    sesion = { cola: [...venc, ...nuevas], vuelta: false, hechas: 0, total: venc.length + nuevas.length };
  }
  async function vistaTarjetas() {
    app.innerHTML = '<p class="cargando">Cargando…</p>';
    if (!vocab) try { vocab = await json('data/vocab.json'); } catch (e) { app.innerHTML = '<div class="tarjeta"><p>No se pudo cargar el vocabulario.</p></div>'; return; }
    if (location.hash !== '#/tarjetas') return;
    if (!sesion) armarSesion();
    pintarTarjetas();
  }
  function pintarTarjetas() {
    const pf = prefT(), st = cuentaTarjetas();
    const v = sesion.cola[0];
    const frente = v && (pf.dir === 'de-es' ? `<div>${v.de}</div>${botonVoz(v.say)}` : `<div>${esc(v.es)}</div>`);
    const atras = v && (pf.dir === 'de-es' ? esc(v.es) : `${v.de} ${botonVoz(v.say)}`);
    const caja = v && A.estado.cards[v.id] ? A.estado.cards[v.id].b : null;
    const dias = b => { const d = INTERVALOS[Math.min(b, INTERVALOS.length - 1)]; return d === 0 ? 'hoy' : d === 1 ? '1 día' : d + ' días'; };
    app.innerHTML = `
      <div class="miga"><a href="#/">Inicio</a> › Tarjetas</div>
      <h1>Tarjetas de vocabulario</h1>
      <div class="tarjeta">
        <div class="entre"><div class="elegir-niveles">${curso.levels.map(l => `<label><input type="checkbox" data-nivel="${l.id}"${pf.niveles.includes(l.id) ? ' checked' : ''}> ${l.id}</label>`).join('')}</div>
          <div class="fila"><button type="button" class="btn chico" data-acc="dir">${pf.dir === 'de-es' ? 'Alemán → español' : 'Español → alemán'}</button></div></div>
        <p class="suave peq" style="margin-top:10px">${st.vistas} de ${st.total} palabras vistas · ${st.sabidas} bien aprendidas · hoy: ${st.venc} para repasar y ${st.nuevas} nuevas. Las palabras que sabes vuelven cada vez más espaciadas (1, 3, 7, 14, 30… días).</p>
      </div>
      ${v ? `<div class="tarjeta tarjeta-vocab" data-acc="voltear">
          <div class="meta">${v.l} · Lektion ${v.n}${caja == null ? ' · <span class="chip">nueva</span>' : ''} · ${sesion.hechas + 1} de ${sesion.total}${sesion.cola.length > sesion.total - sesion.hechas ? ' (+ repeticiones)' : ''}</div>
          ${frente}
          ${sesion.vuelta ? `<div class="resp">${atras}</div>` : '<div class="suave peq">Piensa la respuesta y toca la tarjeta</div>'}
        </div>
        ${sesion.vuelta ? `<div class="califica">
          <button type="button" class="btn" data-cal="0">Otra vez<small>la repito hoy</small></button>
          <button type="button" class="btn" data-cal="1">Difícil<small>mañana</small></button>
          <button type="button" class="btn prim" data-cal="2">La sabía<small>en ${dias((caja ?? 0) + 1)}</small></button>
        </div>` : `<div class="fila" style="justify-content:center"><button type="button" class="btn prim" data-acc="voltear">Mostrar respuesta</button></div>`}`
      : `<div class="tarjeta" style="text-align:center"><h2>Fertig! No hay más tarjetas por hoy.</h2>
          <p class="suave">${pf.niveles.length ? 'Vuelve mañana o agrega otro nivel arriba.' : 'Elige al menos un nivel arriba.'}</p>
          <button type="button" class="btn" data-acc="mas-nuevas">Estudiar ${NUEVAS} palabras nuevas más</button></div>`}`;
  }
  function calificarTarjeta(cal) {
    const v = sesion.cola.shift(), c = A.estado.cards, hoy = hoyDia();
    const ant = c[v.id] ? c[v.id].b : 0;
    let b, d;
    if (cal === 0) { b = 0; d = hoy; sesion.cola.splice(Math.min(sesion.cola.length, 4), 0, v); }
    else if (cal === 1) { b = Math.max(1, ant); d = hoy + 1; sesion.hechas++; }
    else { b = Math.min(ant + 1, INTERVALOS.length - 1); d = hoy + INTERVALOS[b]; sesion.hechas++; }
    c[v.id] = { b, d, t: Date.now() };
    A.guardar();
    sesion.vuelta = false;
    pintarTarjetas();
  }

  // ───────────────────────── ajustes
  let instalar = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalar = e; if (location.hash === '#/ajustes') vistaAjustes(); });
  async function audiosGuardados() {
    if (!('caches' in window)) return new Set();
    const c = await caches.open('dk-audio');
    return new Set((await c.keys()).map(r => { const u = new URL(r.url); return u.pathname.replace(/^.*\/audio\//, 'audio/') + u.search; }));
  }
  async function vistaAjustes() {
    const temaAct = localStorage.getItem('dk-tema') || 'auto';
    const sync = A.sync;
    const guardados = await audiosGuardados();
    if (location.hash !== '#/ajustes') return;
    const enIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone;
    app.innerHTML = `
      <div class="miga"><a href="#/">Inicio</a> › Ajustes</div>
      <h1>Ajustes</h1>

      <div class="tarjeta" id="sync">
        <h2>Usar mi avance en varios dispositivos</h2>
        ${A.conectado ? `
          <p><span class="chip ${sync.fase === 'error' ? 'mal' : 'bien'}">${sync.fase === 'error' ? 'Error' : 'Conectado'}</span>
          ${sync.fase === 'error' ? esc(sync.msg) : sync.ultima ? 'Última sincronización: ' + hace(sync.ultima) + '.' : ''}</p>
          <p class="suave peq">Tu avance se guarda en un Gist secreto de tu cuenta de GitHub y se sincroniza solo cada vez que respondes, al abrir el sitio y al cambiar de app. En otro dispositivo, entra aquí y pega el mismo token.</p>
          <div class="fila"><button type="button" class="btn prim" data-acc="sync-ya">Sincronizar ahora</button>
            <a class="btn" href="https://gist.github.com/${esc(A.gist)}" target="_blank" rel="noopener">Ver el Gist</a>
            <button type="button" class="btn peligro" data-acc="desconectar">Desconectar este dispositivo</button></div>`
        : `
          <p>Ahora tu avance solo está en este navegador. Para seguir en otro dispositivo, conéctalo a tu cuenta de GitHub. Es gratis y se configura una vez en cada dispositivo:</p>
          <ol class="pasos-token">
            <li>Abre <a href="https://github.com/settings/tokens/new?scopes=gist&description=Deutsch%20A1-C2" target="_blank" rel="noopener">crear un token en GitHub</a> (ya viene marcado solo el permiso <b>gist</b>).</li>
            <li>En <b>Expiration</b> elige <b>No expiration</b> (o la fecha que prefieras) y toca <b>Generate token</b>.</li>
            <li>Copia el token (empieza con <code>ghp_</code>) y pégalo aquí. Guárdalo en un lugar seguro: lo usarás en tus otros dispositivos.</li>
          </ol>
          <div class="campo"><label for="token">Token de GitHub</label><input id="token" type="password" autocomplete="off" spellcheck="false" placeholder="ghp_…"></div>
          <div class="fila"><button type="button" class="btn prim" data-acc="conectar">Conectar</button><span id="msg-sync" class="suave peq"></span></div>
          <p class="suave peq" style="margin-top:10px">El token solo puede leer y escribir tus Gists, no tus repositorios. Se queda guardado en este navegador.</p>`}
      </div>

      <div class="tarjeta">
        <h2>Escuchar sin internet</h2>
        <p class="suave peq">Cada audio se guarda la primera vez que lo escuchas. Para tener un nivel completo sin internet (por ejemplo, antes de un viaje), descárgalo aquí. Cada nivel pesa unos 12–16 MB.</p>
        ${curso.levels.map(l => { const n = l.audio.filter(a => guardados.has(a)).length; return `<div class="niv-desc"><span><b>${l.id}</b> <span class="suave peq">${n} de ${l.audio.length} audios guardados</span></span>
          ${n < l.audio.length ? `<button type="button" class="btn chico" data-bajar="${l.id}">Descargar</button>` : '<span class="chip bien">Listo</span>'}</div>`; }).join('')}
        ${guardados.size ? '<div class="fila" style="margin-top:10px"><button type="button" class="btn chico peligro" data-acc="borrar-audios">Borrar los audios guardados</button></div>' : ''}
      </div>

      <div class="tarjeta">
        <h2>Instalar como app</h2>
        ${instalar ? '<p>Instálala para abrirla desde tu pantalla de inicio, a pantalla completa y sin internet.</p><button type="button" class="btn prim" data-acc="instalar">Instalar</button>'
          : enIOS ? '<p>En iPhone o iPad: abre este sitio en Safari, toca <b>Compartir</b> y luego <b>Agregar a inicio</b>.</p>'
          : window.matchMedia('(display-mode: standalone)').matches ? '<p>Ya la estás usando como app.</p>'
          : '<p>En el celular, abre el menú del navegador y elige <b>Instalar app</b> o <b>Agregar a la pantalla principal</b>. En la computadora, busca el ícono de instalar en la barra de direcciones.</p>'}
      </div>

      <div class="tarjeta">
        <h2>Tema</h2>
        <div class="tema-opc">${[['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']].map(([v, t]) => `<button type="button" class="btn chico${temaAct === v ? ' prim' : ''}" data-tema="${v}">${t}</button>`).join('')}</div>
      </div>

      <div class="tarjeta">
        <h2>Respaldo en archivo</h2>
        <p class="suave peq">Descarga tu avance en un archivo o súbelo en otro navegador. Al subirlo se combina con lo que ya tienes (no se pierde nada).</p>
        <div class="fila"><button type="button" class="btn" data-acc="exportar">Descargar mi avance</button>
          <label class="btn">Subir un respaldo<input type="file" accept="application/json,.json" id="importar" hidden></label></div>
      </div>

      <div class="tarjeta">
        <h2>Borrar mi avance</h2>
        <p class="suave peq">Borra calificaciones, respuestas guardadas y tarjetas de este dispositivo${A.conectado ? '. Si estás conectado a GitHub, primero desconéctalo o el avance volverá en la siguiente sincronización' : ''}.</p>
        <div class="fila"><button type="button" class="btn peligro" data-acc="borrar">Borrar todo mi avance</button><span id="confirma-borrar"></span></div>
      </div>
      <p class="suave peq" id="version">Deutsch A1–C2 · ${todas().length} lecciones · ${curso.levels.reduce((t, l) => t + l.lessons.reduce((a, x) => a + (x.forms ? x.forms.length : 0), 0), 0)} prácticas · ${curso.levels.reduce((t, l) => t + l.audio.length, 0)} audios.</p>`;
    if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage('version');
  }
  async function bajarNivel(id, boton) {
    const l = nivel(id); if (!('caches' in window)) { aviso('Este navegador no permite guardar audios.'); return; }
    const c = await caches.open('dk-audio');
    const ya = await audiosGuardados();
    const faltan = l.audio.filter(a => !ya.has(a));
    boton.disabled = true;
    let n = 0;
    for (const a of faltan) {
      try {
        await c.add(a);
        const p = new URL(a, location.href).pathname; // borra la versión anterior del mismo audio
        for (const r of await c.keys()) { const u = new URL(r.url); if (u.pathname === p && !r.url.endsWith(a.slice(a.indexOf('?')))) await c.delete(r); }
      } catch (e) { aviso('Se interrumpió la descarga. Revisa tu conexión.'); boton.disabled = false; boton.textContent = 'Reintentar'; return; }
      boton.textContent = `${++n} / ${faltan.length}`;
    }
    aviso(`Audios de ${id} guardados: ya puedes escucharlos sin internet.`);
    if (location.hash === '#/ajustes') vistaAjustes();
  }

  // ───────────────────────── eventos
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-decir],[data-vel],[data-paso],[data-ir],[data-acc],[data-cal],[data-tema],[data-bajar]');
    if (!t) return;
    if (t.dataset.decir != null) { e.preventDefault(); e.stopPropagation(); hablar(t.dataset.decir); return; }
    if (t.dataset.vel) {
      const box = t.closest('.audio'); box.querySelector('audio').playbackRate = Number(t.dataset.vel);
      box.querySelectorAll('[data-vel]').forEach(b => b.classList.toggle('activo', b === t)); return;
    }
    if (t.dataset.paso != null && lec) {
      if (t.dataset.paso === 'res') { lec.modo = 'resultado'; pintarLeccion(); return; }
      if (lec.modo === 'resultado') lec.modo = 'revision';
      lec.sec = Number(t.dataset.paso); guardarBorrador(); pintarLeccion(); return;
    }
    if (t.dataset.ir != null && lec) { lec.sec = Number(t.dataset.ir); guardarBorrador(); pintarLeccion(); return; }
    if (t.dataset.cal != null) { calificarTarjeta(Number(t.dataset.cal)); return; }
    if (t.dataset.tema) {
      if (t.dataset.tema === 'auto') { localStorage.removeItem('dk-tema'); delete document.documentElement.dataset.tema; }
      else { localStorage.setItem('dk-tema', t.dataset.tema); document.documentElement.dataset.tema = t.dataset.tema; }
      vistaAjustes(); return;
    }
    if (t.dataset.bajar) { bajarNivel(t.dataset.bajar, t); return; }
    const acc = t.dataset.acc;
    if (acc === 'visto') { const l = nivel(t.dataset.l), x = l && l.lessons.find(y => y.n === Number(t.dataset.n)); if (x) { marcarVideo({ ...x, level: l.id }); aviso('Video marcado como visto.'); router(); } return; }
    if (acc === 'enviar') enviar(false);
    else if (acc === 'enviar-ya') enviar(true);
    else if (acc === 'ir-falta') { lec.sec = Number(t.dataset.sec); guardarBorrador(); pintarLeccion(false); document.getElementById('p-' + t.dataset.q)?.scrollIntoView({ block: 'center' }); }
    else if (acc === 'revisar') { lec.modo = 'revision'; lec.sec = lec.L.sections.findIndex(s => s.questions.some(q => q.points > 0)); pintarLeccion(); }
    else if (acc === 'reintentar') { lec.d = nuevoIntento(); lec.modo = 'responder'; lec.sec = 0; pintarLeccion(); }
    else if (acc === 'voltear') { if (!sesion.vuelta) { sesion.vuelta = true; pintarTarjetas(); } }
    else if (acc === 'dir') { const pf = prefT(); pf.dir = pf.dir === 'de-es' ? 'es-de' : 'de-es'; localStorage.setItem('dk-tarjetas', JSON.stringify(pf)); sesion.vuelta = false; pintarTarjetas(); }
    else if (acc === 'mas-nuevas') {
      const pf = prefT(), c = A.estado.cards;
      sesion.cola = vocab.filter(v => pf.niveles.includes(v.l) && !c[v.id]).slice(0, NUEVAS); sesion.total = sesion.cola.length; sesion.hechas = 0; pintarTarjetas();
    }
    else if (acc === 'conectar') {
      const tok = document.getElementById('token').value.trim(), msg = document.getElementById('msg-sync');
      if (!/^(ghp_|github_pat_|gho_)/.test(tok)) { msg.textContent = 'Pega el token completo (empieza con ghp_).'; return; }
      t.disabled = true; msg.textContent = 'Conectando…';
      try { await A.conectar(tok); aviso('Listo: tu avance ya se sincroniza con GitHub.'); vistaAjustes(); }
      catch (err) { msg.textContent = err.message || 'No se pudo conectar.'; t.disabled = false; }
    }
    else if (acc === 'sync-ya') { await A.sincronizar(); if (location.hash === '#/ajustes') vistaAjustes(); }
    else if (acc === 'desconectar') { A.desconectar(); aviso('Este dispositivo ya no se sincroniza. Tu avance sigue guardado aquí y en el Gist.'); vistaAjustes(); }
    else if (acc === 'instalar' && instalar) { instalar.prompt(); await instalar.userChoice; instalar = null; vistaAjustes(); }
    else if (acc === 'exportar') {
      const blob = new Blob([JSON.stringify(A.estado, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `deutsch-avance-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    else if (acc === 'borrar-audios') { await caches.delete('dk-audio'); aviso('Audios borrados.'); vistaAjustes(); }
    else if (acc === 'borrar') {
      document.getElementById('confirma-borrar').innerHTML = '<button type="button" class="btn peligro" data-acc="borrar-si">Sí, borrar todo</button> <span class="suave peq">No se puede deshacer.</span>';
    }
    else if (acc === 'borrar-si') { A.borrarTodo(); sesion = null; aviso('Avance borrado.'); vistaAjustes(); }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'ver-trad') { document.querySelectorAll('.trad').forEach(x => { x.hidden = !t.checked; }); return; }
    if (t.dataset.nivel) {
      const pf = prefT();
      pf.niveles = [...document.querySelectorAll('[data-nivel]')].filter(x => x.checked).map(x => x.dataset.nivel);
      localStorage.setItem('dk-tarjetas', JSON.stringify(pf)); armarSesion(); pintarTarjetas(); return;
    }
    if (t.id === 'importar' && t.files[0]) {
      t.files[0].text().then(txt => {
        const s = JSON.parse(txt);
        if (!s || s.v !== 1) throw new Error();
        A.mezclarCon(s); aviso('Respaldo combinado con tu avance.');
      }).catch(() => aviso('Ese archivo no es un respaldo de este curso.'));
      return;
    }
    if (!lec || lec.modo !== 'responder' || !t.dataset.q) return;
    const q = preguntas(lec.L).find(x => x.id === t.dataset.q); if (!q) return;
    const a = lec.d.a;
    if (q.type === 'radio') a[q.id] = Number(t.value);
    else if (q.type === 'tf') a[q.id] = t.value === 'true';
    else if (q.type === 'check') a[q.id] = [...document.querySelectorAll(`input[data-q="${q.id}"]:checked`)].map(x => Number(x.value));
    else if (q.type === 'match') { a[q.id] = a[q.id] || {}; if (t.value === '') delete a[q.id][t.dataset.i]; else a[q.id][t.dataset.i] = Number(t.value); }
    guardarBorrador();
    actualizarPasos();
  });
  let textoT;
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.tagName !== 'TEXTAREA' || !lec || lec.modo !== 'responder' || !t.dataset.q) return;
    lec.d.a[t.dataset.q] = t.value;
    clearTimeout(textoT); textoT = setTimeout(guardarBorrador, 600);
  });
  function actualizarPasos() {
    document.querySelectorAll('.pasos [data-paso]').forEach(b => {
      const s = lec.L.sections[Number(b.dataset.paso)]; if (!s) return;
      const qs = s.questions.filter(q => q.points > 0); if (!qs.length) return;
      const c = qs.filter(q => contestada(q, lec.d.a[q.id])).length;
      const cu = b.querySelector('.cuenta'); if (cu) cu.textContent = `${c}/${qs.length}`;
      b.classList.toggle('completa', c === qs.length);
    });
  }
  // Un solo audio o video a la vez
  document.addEventListener('play', e => { document.querySelectorAll('audio,video').forEach(a => { if (a !== e.target) a.pause(); }); }, true);
  // El video cuenta como visto al llegar al final
  document.addEventListener('ended', e => {
    const v = e.target; if (!v.dataset || !v.dataset.vid) return;
    const [lv, n] = v.dataset.vid.split('/'), l = nivel(lv), x = l && l.lessons.find(y => y.n === Number(n));
    if (x && !videoVisto({ ...x, level: lv })) { marcarVideo({ ...x, level: lv }); aviso('Video visto: cuenta en tus horas de estudio.'); }
  }, true);

  // ───────────────────────── diccionario
  // data/dic.json = { e: [[alemán, español, nivel]], f: { forma: [índices] } } (lo arma tools/diccionario.mjs).
  // buscarPalabra repite la lógica de buscar() de tools/diccionario.mjs: si cambias una, cambia la otra.
  let dic = null, dicCarga = null;
  const cargarDic = () => dicCarga || (dicCarga = json('data/dic.json').then(d => (dic = d)).catch(e => { dicCarga = null; throw e; }));
  const U20 = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
  const DEC = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
  const n2w = (n, ein) => n < 20 ? (n === 1 && ein ? 'ein' : U20[n]) : n < 100 ? (n % 10 ? (n % 10 === 1 ? 'ein' : U20[n % 10]) + 'und' : '') + DEC[Math.floor(n / 10)]
    : n < 1000 ? (Math.floor(n / 100) === 1 ? 'ein' : U20[Math.floor(n / 100)]) + 'hundert' + (n % 100 ? n2w(n % 100) : '') : n2w(Math.floor(n / 1000), true) + 'tausend' + (n % 1000 ? n2w(n % 1000) : '');
  let NUMS = null;
  function numero(w) {
    const x = w.toLowerCase();
    if (!/^(null|ein|zwei|drei|vier|fünf|sechs|sieb|acht|neun|zehn|elf|zwölf|zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig|hundert|tausend)/.test(x)) return null;
    if (!NUMS) { NUMS = new Map([['', 0], ['hundert', 100]]); for (let n = 0; n < 1000; n++) { NUMS.set(n2w(n), n); if (n >= 100 && n < 200) NUMS.set('hundert' + (n % 100 ? n2w(n % 100) : ''), n); } }
    const m = /^(.*?)tausend(.*)$/.exec(x);
    if (m) { const a = m[1] === '' || m[1] === 'ein' ? 1 : NUMS.get(m[1]), b = NUMS.get(m[2]); return a != null && b != null ? a * 1000 + b : null; }
    return NUMS.has(x) && x !== '' ? NUMS.get(x) : null;
  }
  function directo(w) {
    const r = [];
    for (const c of [w, w.toLowerCase(), w[0].toUpperCase() + w.slice(1).toLowerCase()]) for (const i of dic.f[c] || []) if (!r.includes(i)) r.push(i);
    return r;
  }
  const may = x => x[0].toUpperCase() + x.slice(1);
  function compuesto(w, prof = 0) {
    for (let k = 3; k <= w.length - 3; k++) {
      const cola = w.slice(k), cabeza = w.slice(0, k);
      let t = directo(may(cola)).length ? [[cola, directo(may(cola))]] : null;
      if (!t && prof < 2) t = compuesto(may(cola), prof + 1);
      if (!t) continue;
      for (const h of [cabeza, cabeza.replace(/s$/, ''), cabeza.replace(/en$/, ''), cabeza.replace(/n$/, ''), cabeza.replace(/es$/, ''), cabeza.replace(/er$/, ''), cabeza + 'e']) {
        if (h.length < 3) continue;
        const i = directo(h); if (i.length) return [[cabeza, i], ...t];
      }
    }
    if (prof === 0) for (const t of ['straße', 'platz', 'allee', 'weg', 'markt', 'park']) if (w.toLowerCase().endsWith(t) && w.length > t.length + 2) {
      const c = w.slice(-t.length), i = directo(may(c)); if (i.length) return [[w.slice(0, -t.length), []], [c, i]];
    }
    return null;
  }
  function buscarPalabra(w) {
    if (!w || !dic) return null;
    if (w.includes('-')) { const r = directo(w); if (r.length) return { i: r }; const ps = w.split('-').filter(x => x.length > 1); return ps.length ? buscarPalabra(ps[ps.length - 1]) : null; }
    const r = directo(w); if (r.length) return { i: r };
    const n = numero(w); if (n != null) return { n };
    if (w.length >= 7) { const c = compuesto(w); if (c) return { c }; }
    const fr = dic.p[w.toLowerCase()]; if (fr) return { i: fr };
    return null;
  }
  const entradaHtml = (i, chico) => { const [de, es, l] = dic.e[i]; return `<div class="dic-e${chico ? ' chico' : ''}"><div><b>${esc(de)}</b>${l ? ` <span class="nv">${l}</span>` : ''}<br><span>${esc(es)}</span></div>${botonVoz(de.replace(/,\s*-.*$/, '').replace(/\s*[—\/].*$/, ''))}</div>`; };
  function resultadoHtml(w, r, max = 3) {
    if (!r) return `<p class="dic-nada">No está en el diccionario del curso.</p>`;
    if (r.n != null) return `<div class="dic-e"><div><b>${esc(w)}</b><br><span>${r.n.toLocaleString('es-MX')} (número)</span></div>${botonVoz(w)}</div>`;
    if (r.c) return `<p class="peq suave">Palabra compuesta: ${r.c.map(x => esc(x[0])).join(' + ')}</p>` + r.c.map(([p, is]) => is.length ? entradaHtml(is[0], true) : `<div class="dic-e chico"><div><b>${esc(p)}</b><br><span class="suave">(nombre propio)</span></div></div>`).join('');
    const fr = (dic.p[w.toLowerCase()] || []).filter(i => !r.i.includes(i)).slice(0, 2);
    return r.i.slice(0, max).map(i => entradaHtml(i)).join('') + (fr.length ? `<p class="peq suave dic-fr">En frases:</p>${fr.map(i => entradaHtml(i, true)).join('')}` : '');
  }

  // Globo: glosas del texto ({palabra|significado}) y palabras del diccionario
  const globo = document.getElementById('globo');
  let globoFijo = false;
  function ponerGlobo(rect) {
    const g = globo.getBoundingClientRect();
    let x = rect.left + rect.width / 2 - g.width / 2; x = Math.max(8, Math.min(window.innerWidth - g.width - 8, x));
    let y = rect.top - g.height - 8; if (y < 60) y = rect.bottom + 8;
    globo.style.left = x + 'px'; globo.style.top = y + 'px';
  }
  function cerrarGlobo() { globo.hidden = true; globoFijo = false; globo.classList.remove('dic'); if (window.CSS && CSS.highlights) CSS.highlights.delete('palabra'); }
  function mostrarGlosa(el) {
    globo.classList.remove('dic'); globoFijo = false;
    globo.textContent = el.dataset.m; globo.hidden = false;
    ponerGlobo(el.getBoundingClientRect());
  }
  // Dónde se puede tocar una palabra para ver su significado (textos en alemán; no en las opciones de respuesta)
  const ZONA_DIC = '.dialogo .linea, .lectura, .gram, .consejos, details.modelo, .preg .enun .t';
  const MIXTA = '.gram, .consejos, .preg .enun .t'; // alemán y español juntos: solo se abre si la palabra está en el diccionario
  const NO_DIC = '.quien, .trad, .gl, button, a, input, textarea, select, label, summary';
  function palabraEn(x, y) {
    let nodo, off;
    if (document.caretPositionFromPoint) { const c = document.caretPositionFromPoint(x, y); if (!c) return null; nodo = c.offsetNode; off = c.offset; }
    else if (document.caretRangeFromPoint) { const c = document.caretRangeFromPoint(x, y); if (!c) return null; nodo = c.startContainer; off = c.startOffset; }
    else return null;
    if (!nodo || nodo.nodeType !== 3) return null;
    const t = nodo.textContent, L = /[\p{L}-]/u;
    let a = off, b = off;
    while (a > 0 && L.test(t[a - 1])) a--;
    while (b < t.length && L.test(t[b])) b++;
    const w = t.slice(a, b).replace(/^-+|-+$/g, '');
    if (!/\p{L}/u.test(w)) return null;
    const r = document.createRange(); r.setStart(nodo, a + t.slice(a, b).indexOf(w)); r.setEnd(nodo, a + t.slice(a, b).indexOf(w) + w.length);
    const rect = r.getBoundingClientRect();
    if (x < rect.left - 2 || x > rect.right + 2 || y < rect.top - 2 || y > rect.bottom + 2) return null; // tocó un espacio, no una palabra
    const ctx = (nodo.parentElement && nodo.parentElement.closest(ZONA_DIC) || nodo.parentElement || nodo).textContent;
    return { w, r, rect, ctx };
  }
  // Frases del curso que contienen la palabra y aparecen en el texto que se tocó («Guten Tag», «es gibt», «zu Hause»)
  const normF = t => ' ' + t.toLowerCase().replace(/<[^>]+>/g, ' ').replace(/[^\p{L}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const enContexto = (w, ctx) => { const c = normF(ctx); return (dic.p[w.toLowerCase()] || []).filter(i => { const d = normF(dic.e[i][0].split(/\s+[—\/]\s+/)[0]); return d.trim().includes(' ') && c.includes(d); }); };
  async function mostrarPalabra(p) {
    try { await cargarDic(); } catch (e) { aviso('No se pudo cargar el diccionario.'); return; }
    let r = buscarPalabra(p.w);
    if (!r && p.mixta) { cerrarGlobo(); return; }
    const fr = p.ctx ? enContexto(p.w, p.ctx) : [];
    if (fr.length) r = r && r.i ? { i: [...fr, ...r.i.filter(i => !fr.includes(i))] } : { i: fr };
    globo.classList.add('dic'); globoFijo = true;
    globo.innerHTML = resultadoHtml(p.w, r) + `<a class="dic-ir" href="#/diccionario/${encodeURIComponent(p.w)}">Abrir en el diccionario</a>`;
    globo.hidden = false;
    if (window.CSS && CSS.highlights && window.Highlight) CSS.highlights.set('palabra', new Highlight(p.r));
    ponerGlobo(p.rect);
  }
  document.addEventListener('click', e => {
    if (e.target.closest('#globo')) { if (e.target.closest('.dic-ir')) cerrarGlobo(); return; }
    const g = e.target.closest('.gl'); if (g) { mostrarGlosa(g); return; }
    if (window.getSelection && String(getSelection()).trim()) return; // está seleccionando texto
    if (e.target.closest(ZONA_DIC) && !e.target.closest(NO_DIC)) { const p = palabraEn(e.clientX, e.clientY); if (p) { p.mixta = !!e.target.closest(MIXTA); mostrarPalabra(p); return; } }
    cerrarGlobo();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !globo.hidden) cerrarGlobo(); });
  document.addEventListener('focusin', e => { const g = e.target.closest && e.target.closest('.gl'); if (g) mostrarGlosa(g); });
  document.addEventListener('mouseover', e => { const g = e.target.closest && e.target.closest('.gl'); if (g && !globoFijo && matchMedia('(hover: hover)').matches) mostrarGlosa(g); });
  document.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('.gl') && !globoFijo && matchMedia('(hover: hover)').matches) globo.hidden = true; });
  window.addEventListener('scroll', cerrarGlobo, { passive: true });

  // Vista del diccionario: buscar en alemán (también formas conjugadas) o en español
  const sinAcento = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
  async function vistaDiccionario(q0 = '') {
    app.innerHTML = '<p class="cargando">Cargando el diccionario…</p>';
    try { await cargarDic(); } catch (e) { app.innerHTML = '<div class="tarjeta"><p>No se pudo cargar el diccionario. Revisa tu conexión.</p></div>'; return; }
    if (!location.hash.startsWith('#/diccionario')) return;
    const niv = localStorage.getItem('dk-dic-nivel') || '';
    app.innerHTML = `<div class="miga"><a href="#/">Inicio</a> › Diccionario</div>
      <h1>Diccionario</h1>
      <p class="suave">${dic.e.length.toLocaleString('es-MX')} palabras y frases del curso. Escribe en alemán (también sirven formas como <i>wohnst</i> o <i>Bücher</i>) o en español.
      En las lecciones, <b>toca cualquier palabra en alemán</b> para ver su significado.</p>
      <div class="tarjeta">
        <input type="search" id="dic-q" class="dic-q" placeholder="Buscar: Haus, gegangen, comer…" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(q0)}">
        <div class="chips dic-niv">${['', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(l => `<button type="button" class="chip${l === niv ? ' activo' : ''}" data-dicniv="${l}">${l || 'Todos'}</button>`).join('')}</div>
        <div id="dic-res" class="dic-res"></div>
      </div>`;
    const inp = document.getElementById('dic-q'), res = document.getElementById('dic-res');
    const pintar = () => {
      const q = inp.value.trim(), nv = localStorage.getItem('dk-dic-nivel') || '';
      if (q.length < 2) { res.innerHTML = '<p class="suave peq">Escribe al menos dos letras.</p>'; return; }
      const forma = /^[\p{L}-]+$/u.test(q) ? buscarPalabra(q) : null;
      let h = '';
      if (forma && forma.n != null) h += resultadoHtml(q, forma);
      else if (forma && forma.c) h += `<div class="dic-forma">${resultadoHtml(q, forma)}</div>`;
      const vistos = new Set(forma && forma.i ? forma.i : []);
      if (forma && forma.i) { h += `<div class="dic-forma">${forma.i.map(i => entradaHtml(i)).join('')}</div>`; (dic.p[q.toLowerCase()] || []).forEach(i => vistos.add(i)); }
      const s = sinAcento(q), lista = [], rx = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const palabra = new RegExp('(^|[^a-z])' + rx + '($|[^a-z])'), inicio = new RegExp('(^|[^a-z])' + rx);
      dic.e.forEach(([de, es, l], i) => {
        if (vistos.has(i) || (nv && l !== nv)) return;
        const d = sinAcento(de), e = sinAcento(es);
        const p = d.replace(/^(der|die|das|sich) /, '').startsWith(s) ? 0 : palabra.test(e) ? 1 : d.includes(s) ? 2 : inicio.test(e) ? 3 : e.includes(s) ? 4 : -1;
        if (p >= 0) lista.push([p, d.length, i]);
      });
      lista.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      h += lista.slice(0, 60).map(x => entradaHtml(x[2])).join('');
      if (lista.length > 60) h += `<p class="suave peq">${lista.length - 60} resultados más: escribe algo más preciso.</p>`;
      res.innerHTML = h || `<p class="dic-nada">No encontré «${esc(q)}».</p>`;
    };
    let tm = null;
    inp.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { pintar(); history.replaceState(null, '', '#/diccionario' + (inp.value.trim() ? '/' + encodeURIComponent(inp.value.trim()) : '')); }, 150); });
    app.querySelector('.dic-niv').addEventListener('click', e => {
      const b = e.target.closest('[data-dicniv]'); if (!b) return;
      localStorage.setItem('dk-dic-nivel', b.dataset.dicniv);
      app.querySelectorAll('[data-dicniv]').forEach(x => x.classList.toggle('activo', x === b)); pintar();
    });
    pintar();
    if (!q0 && matchMedia('(hover: hover)').matches) inp.focus();
  }

  // Sincronización en la barra
  const botonSync = document.getElementById('estado-sync');
  A.alCambiarSync(st => {
    botonSync.hidden = st.fase === 'apagado';
    botonSync.className = 'sync ' + (st.fase === 'trabajando' ? 'trabajando' : st.fase === 'error' ? 'error' : 'ok');
    botonSync.textContent = st.fase === 'trabajando' ? 'Sincronizando' : st.fase === 'error' ? 'Sin sincronizar' : 'Sincronizado';
    botonSync.title = st.fase === 'error' ? st.msg : st.ultima ? 'Última sincronización: ' + hace(st.ultima) : '';
  });
  botonSync.addEventListener('click', () => { if (A.sync.fase === 'error') location.hash = '#/ajustes'; else A.sincronizar(); });
  document.addEventListener('avance-remoto', () => {
    const h = location.hash;
    if (h === '' || h === '#/' || h.startsWith('#/nivel/') || h === '#/plan' || h === '#/horas') router();
    else if (h === '#/tarjetas' && sesion && !sesion.hechas) { armarSesion(); pintarTarjetas(); }
  });

  // ───────────────────────── rutas
  async function router() {
    cerrarGlobo();
    const h = location.hash.replace(/^#\/?/, '');
    const p = h.split('/').filter(Boolean).map(decodeURIComponent);
    document.querySelectorAll('.menu a').forEach(a => a.classList.toggle('activo',
      a.dataset.ruta === (p[0] === 'gramatica' ? 'gramatica' : p[0] === 'tarjetas' ? 'tarjetas' : p[0] === 'ajustes' ? 'ajustes' : p[0] === 'plan' ? 'plan' : p[0] === 'diccionario' ? 'diccionario' : !p[0] || ['nivel', 'leccion', 'practica', 'video', 'horas'].includes(p[0]) ? 'inicio' : '')));
    if (p[0] !== 'leccion' && p[0] !== 'practica') lec = null;
    if (p[0] !== 'tarjetas') sesion = null;
    if (!p[0]) vistaInicio();
    else if (p[0] === 'nivel') vistaNivel(p[1]);
    else if (p[0] === 'leccion') await vistaLeccion(p[1], p[2]);
    else if (p[0] === 'practica') await vistaLeccion(p[1], p[2], p[3]);
    else if (p[0] === 'video') vistaVideo(p[1], p[2]);
    else if (p[0] === 'horas') vistaHoras();
    else if (p[0] === 'plan') vistaPlan();
    else if (p[0] === 'gramatica') p[2] ? await vistaGramatica(p[1], p[2]) : vistaGramaticaIndice(p[1]);
    else if (p[0] === 'diccionario') await vistaDiccionario(p[1] || '');
    else if (p[0] === 'tarjetas') await vistaTarjetas();
    else if (p[0] === 'ajustes') await vistaAjustes();
    else vista404();
    if (!p[0] || p[0] === 'nivel' || p[0] === 'ajustes' || p[0] === 'horas' || p[0] === 'video' || (p[0] === 'gramatica' && !p[2])) window.scrollTo({ top: 0 });
  }
  window.addEventListener('hashchange', router);

  // ───────────────────────── arranque
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', e => {
      if (e.data && e.data.version) { const v = document.getElementById('version'); if (v) v.textContent += ` Versión ${e.data.version}.`; }
    });
    let recargado = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargado && navigator.serviceWorker.controller) { recargado = true; aviso('Se actualizó el curso a la versión más reciente.'); } });
  }
  json('data/curso.json').then(c => {
    curso = c;
    json('data/vocab.json').then(v => { vocab = v; if (!location.hash || location.hash === '#/') vistaInicio(); }).catch(() => {});
    router();
  }).catch(() => { app.innerHTML = '<div class="tarjeta"><h2>No se pudo cargar el curso</h2><p>Revisa tu conexión y vuelve a abrir la página.</p></div>'; });
})();
