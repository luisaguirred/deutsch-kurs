// Genera los datos del sitio a partir de fuente/ (las lecciones de EduOffline):
//   docs/data/curso.json        índice de niveles y lecciones
//   docs/data/<nivel>/LNN.json  cada lección (secciones, reactivos, audios)
//   docs/data/vocab.json        vocabulario para las tarjetas
//   docs/sw.js                  service worker con la lista de archivos y su versión
//   node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { construir as dicConstruir, buscar as dicBuscar } from './diccionario.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = path.join(RAIZ, 'docs');
const require = createRequire(import.meta.url);
const FILES = { A1: ['l1', 'l2', 'l3', 'l4'], A2: ['a2-1', 'a2-2', 'a2-3'], B1: ['b1-1', 'b1-2', 'b1-3'],
  B2: ['b2-1', 'b2-2', 'b2-3'], C1: ['c1-1', 'c1-2', 'c1-3'], C2: ['c2-1', 'c2-2', 'c2-3'] };
// Modelo de horas, explicaciones y prácticas (A1–C1); C2 se queda solo con sus lecciones
const C = require(path.join(RAIZ, 'fuente', 'course.js'));
const CON_EXP = new Map(C.lessons().map(L => [L.key, L]));
const PRACS = C.practices();
const NOMBRES = { A1: 'Principiante', A2: 'Básico', B1: 'Intermedio', B2: 'Intermedio alto', C1: 'Avanzado', C2: 'Dominio' };

const pad = n => String(n).padStart(2, '0');
const escA = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// {palabra|significado} → palabra que muestra su significado al tocarla
// Las glosas también van al diccionario (con el nivel donde aparecen)
let NIVEL_ACT = 'A1'; const GLOSAS = [];
const gloss = s => String(s).replace(/\{([^|}]*)\|([^}]*)\}/g, (_, a, b) => {
  if (!b.trim()) return a;
  GLOSAS.push({ de: a.replace(/<[^>]+>/g, '').trim(), es: b.trim(), l: NIVEL_ACT });
  return `<span class="gl" tabindex="0" data-m="${escA(b.trim())}">${a}</span>`;
});
const plain = s => String(s).replace(/\{([^|}]*)\|[^}]*\}/g, '$1').replace(/<[^>]+>/g, '');
const colorArt = (s, pl) => s.replace(/\b(der|die|das)\b(?= [A-ZÄÖÜ])/g, a => `<span class="art-${pl && a === 'die' ? 'pl' : a}">${a}</span>`);
// Los textos de gramática traen colores en línea de EduOffline: se cambian por clases (sirven en tema oscuro)
const COLORES = { '#3b82f6': 'der', '#ef4444': 'die', '#22c55e': 'das', '#f59e0b': 'pl' };
const clases = s => String(s).replace(/<span style="color:(#[0-9a-f]{6})">/gi, (m, c) => COLORES[c.toLowerCase()] ? `<span class="art-${COLORES[c.toLowerCase()]}">` : m);
const gramHtml = lines => lines.map(l => l === '' ? '' : l.startsWith('#') ? `<h3>${gloss(clases(l.slice(1)))}</h3>` : `<p>${gloss(clases(l))}</p>`).join('\n');
const vocabSpeech = ([de, , say]) => say || de.replace(/,\s*-[^\s,]*/g, '').replace(/\s*\(Pl\.\)/g, '').replace(/\s*\(([^)]*)\)/g, ', $1').replace(/\s+[—\/]\s+/g, ', ');

function pregunta(q, id) {
  const base = { id, label: gloss(clases(q.label)), exp: q.explanation ? gloss(clases(q.explanation)) : '' };
  if (q.type === 'radio') return { ...base, type: 'radio', options: q.options.map(o => gloss(String(o))), correct: q.correct_option ?? 0 };
  if (q.type === 'truefalse') return { ...base, type: 'tf', correct: q.correct === 'true' };
  if (q.type === 'check') return { ...base, type: 'check', options: q.options.map(o => gloss(String(o))), correct: q.correct_options };
  if (q.type === 'match') return { ...base, type: 'match', pairs: q.items.map(it => [gloss(it.left), gloss(it.right)]) };
  throw new Error('Tipo desconocido: ' + q.type);
}

function scaleTo100(qs) {
  const scored = qs.filter(q => q.points > 0);
  const total = scored.reduce((t, q) => t + q.points, 0);
  let used = 0;
  scored.forEach((q, i) => {
    q.points = i === scored.length - 1 ? Math.round((100 - used) * 100) / 100 : Math.round(q.points * 100 / total * 100) / 100;
    used = Math.round((used + q.points) * 100) / 100;
  });
}

function leccion(LEVEL, L, audios) {
  const A1 = LEVEL === 'A1', adv = !A1 || L.n >= 9;
  const lv = LEVEL.toLowerCase(), k = s => `L${pad(L.n)}-${s}`;
  const audio = s => audios.has(`${lv}/${k(s)}.mp3`) ? aurl(`${lv}/${k(s)}.mp3`) : null;
  const sections = []; let qi = 0; const todas = [];
  const sec = (o, qs) => {
    o.questions = (qs || []).map(q => { const p = pregunta(q, 'q' + (++qi)); p.points = p.type === 'match' ? 2 : 1; todas.push(p); return p; });
    sections.push(o);
  };
  sec({ id: 'intro', kind: 'intro', title: L.test ? 'Inicio' : 'Ziele', story: L.story || '', goals: L.goals,
    note: L.test ? '' : 'Puedes repetir la lección las veces que quieras. Al enviarla verás tu calificación y las respuestas correctas. Si sacas menos de 80 %, repasa la gramática y vuelve a intentarlo antes de pasar a la siguiente.' });
  if (L.vocab) sec({ id: 'wortschatz', kind: 'vocab', title: adv ? 'Wortschatz' : 'Wortschatz (Vocabulario)', intro: L.vocab.intro, audio: audio('wortschatz'),
    items: L.vocab.items.map(it => ({ de: colorArt(`<b>${it[0]}</b>`, /\(Pl\.\)/.test(it[0])), es: it[1], say: vocabSpeech(it) })) }, L.vocab.q);
  if (L.dialog) sec({ id: 'dialog', kind: 'dialog', title: `Dialog: ${L.dialog.title}`, intro: L.dialog.intro, audio: audio('dialog'),
    glossHint: !A1 || L.n >= 5,
    lines: L.dialog.lines.map(([s, t, es]) => ({ s, t: gloss(t), es: es && A1 && L.n <= 4 ? es : (es || '') , showEs: !!(es && A1 && L.n <= 4) })) }, L.dialog.q);
  if (L.gram) sec({ id: 'grammatik', kind: 'gram', title: adv ? 'Grammatik' : 'Grammatik (Gramática)', html: gramHtml(L.gram.html) }, L.gram.q);
  if (L.ueb && L.ueb.length) sec({ id: 'uebungen', kind: 'ueb', title: L.test ? 'Teil 3: Grammatik und Wortschatz' : adv ? 'Übungen' : 'Übungen (Ejercicios)',
    intro: L.test ? 'Wählen Sie die richtige Antwort.' : 'Practica todo lo de la lección. ' + (!A1 || L.n >= 5 ? 'Las instrucciones ya vienen en alemán: <i>Wähle die richtige Antwort</i> = elige la respuesta correcta.' : 'Elige la respuesta correcta.') }, L.ueb);
  if (L.lesen) sec({ id: 'lesen', kind: 'lesen', title: L.test && L.lesen.title ? L.lesen.title : (adv ? 'Lesen: ' : 'Lesen (Lectura): ') + L.lesen.title,
    intro: L.lesen.intro, paras: L.lesen.text.map(t => t === '' ? '' : gloss(t)), compact: !!L.test }, L.lesen.q);
  if (L.hoer) sec({ id: 'hoeren', kind: 'hoer', title: L.hoer.title || (adv ? 'Hören' : 'Hören (Comprensión auditiva)'), intro: L.hoer.intro, audio: audio('hoeren'),
    transcript: L.hoer.lines.map(([s, t]) => ({ s, t: plain(t) })) }, L.hoer.q);
  if (L.schreiben) {
    sections.push({ id: 'schreiben', kind: 'schreiben', title: L.schreiben.title, intro: L.schreiben.intro,
      questions: [{ id: 'q' + (++qi), type: 'text', label: L.schreiben.prompt, points: 0 }] });
  }
  scaleTo100(todas);
  // Las secciones de audio sin archivo no deben existir: el curso está completo con audio
  for (const s of sections) if ('audio' in s && !s.audio) throw new Error(`Falta audio: ${LEVEL} L${pad(L.n)} ${s.id}`);
  return {
    level: LEVEL, n: L.n, key: `${LEVEL}-${pad(L.n)}`, test: !!L.test, pass: L.test ? 60 : 80,
    title: L.test ? `Abschlusstest ${LEVEL}` : L.title, sections,
    completion: L.test ? `Herzlichen Glückwunsch! Con 60 % o más apruebas el nivel ${LEVEL}.` : `Sehr gut! Terminaste la Lektion ${L.n}. Revisa tus errores antes de seguir.`
  };
}

// ── Prácticas: mismas secciones que una lección (lesen, hoer, ueb, schreiben) con su propio título corto
const PARTE = { read: 'Lesen', listen: 'Hören', language: 'Übungen', write: 'Schreiben', speak: 'Sprechen' };
const PARTE_ES = { read: 'Lectura', listen: 'Comprensión auditiva', language: 'Ejercicios', write: 'Escritura', speak: 'Expresión oral' };
const lista = (t, xs) => `<div class="consejos"><b>${t}</b><ul>${xs.map(x => `<li>${gloss(x)}</li>`).join('')}</ul></div>`;
function practica(P, audios) {
  const lv = P.level.toLowerCase(), es = ['A1', 'A2'].includes(P.level);
  const tit = (k, t) => `${PARTE[k]}${es ? ` (${PARTE_ES[k]})` : ''}${t ? ': ' + t : ''}`;
  const sections = []; let qi = 0, nl = 0; const todas = [];
  const sec = (o, qs) => {
    o.questions = (qs || []).map(q => { const p = pregunta(q, 'q' + (++qi)); p.points = p.type === 'match' ? 2 : 1; todas.push(p); return p; });
    sections.push(o); return o;
  };
  sec({ id: 'intro', kind: 'intro', short: 'Inicio', title: P.title, story: P.intro || '', goalsTitle: 'Partes de esta práctica:',
    goals: P.parts.map(x => tit(x.kind, x.title)),
    note: 'Al enviarla verás tu calificación, las respuestas correctas y la explicación de cada error. Se aprueba con 70 %. La escritura y la expresión oral no se califican solas: hazlas completas y compáralas con el modelo.' });
  P.parts.forEach((x, i) => {
    const id = x.kind + (i + 1);
    if (x.kind === 'read') sec({ id, kind: 'lesen', short: PARTE.read, title: tit('read', x.title), intro: x.intro || '', paras: x.text.map(t => gloss(t)) }, x.q);
    else if (x.kind === 'listen') {
      const f = `${lv}/${P.key}${nl ? '-' + (nl + 1) : ''}.mp3`; nl++;
      sec({ id, kind: 'hoer', short: PARTE.listen, title: tit('listen', x.title), intro: x.intro || '', audio: audios.has(f) ? aurl(f) : null,
        transcript: x.lines.map(([s, t]) => ({ s, t: plain(t) })) }, x.q);
    } else if (x.kind === 'language') sec({ id, kind: 'ueb', short: PARTE.language, title: tit('language', x.title),
      intro: (x.note ? `<div class="gram">${gramHtml(x.note)}</div>` : '') + (x.intro || (es ? 'Elige la respuesta correcta. Si te equivocas, al revisar verás por qué.' : 'Wähle die richtige Antwort. Bei Fehlern siehst du beim Überprüfen eine Erklärung.')) }, x.q);
    else if (x.kind === 'write') {
      const o = sec({ id, kind: 'schreiben', short: PARTE.write, title: tit('write', x.title), intro: x.intro || '',
        nota: 'Esta parte no se califica sola. Escribe primero tu texto y después compáralo con el modelo.',
        html: (x.write.tips ? lista('Frases útiles', x.write.tips) : '') + (x.write.model ? `<details class="modelo"><summary>Ver un texto modelo (después de escribir el tuyo)</summary><div class="lectura">${x.write.model.map(t => `<p>${gloss(t)}</p>`).join('')}</div></details>` : '') }, []);
      o.questions = (x.write.tasks || [x.write]).map(w => ({ id: 'q' + (++qi), type: 'text', points: 0, label: w.prompt + (w.words ? ` <span class="suave">(unas ${w.words} palabras)</span>` : '') }));
    } else if (x.kind === 'speak') {
      const o = sec({ id, kind: 'schreiben', short: PARTE.speak, title: tit('speak', x.title), intro: '',
        nota: 'Prepárate unos minutos y habla en voz alta de 1 a 2 minutos. Grábate con el celular, escúchate y repítelo. Abajo puedes anotar las ideas clave (opcional).',
        html: x.speak.tips ? lista('Frases útiles', x.speak.tips) : '' }, []);
      o.questions = x.speak.tasks.map(t => ({ id: 'q' + (++qi), type: 'text', points: 0, label: gloss(t) }));
    } else throw new Error('Parte desconocida ' + x.kind + ' en ' + P.key);
  });
  scaleTo100(todas);
  for (const s of sections) if ('audio' in s && !s.audio) faltan.push(P.key);
  return { level: P.level, n: P.s, p: P.n, key: P.key, practice: true, test: false, pass: 70, title: P.title, sections,
    completion: '¡Muy bien! Revisa tus errores y sus explicaciones. Luego haz la escritura y la expresión oral completas.' };
}
const faltan = [];
// Duración de un video (segundos) con ffprobe
const duracion = f => { try { return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString()) || 0; } catch (e) { return 0; } };

// ── Generar
// Cada audio lleva ?v=<huella de su contenido>: si el archivo cambia (p. ej. se regeneró la voz), cambia la
// dirección y el service worker descarga el nuevo en vez de seguir sirviendo el que ya tenía guardado.
const audios = new Map();
for (const lv of fs.readdirSync(path.join(DOCS, 'audio'))) for (const f of fs.readdirSync(path.join(DOCS, 'audio', lv)))
  audios.set(`${lv}/${f}`, crypto.createHash('md5').update(fs.readFileSync(path.join(DOCS, 'audio', lv, f))).digest('hex').slice(0, 8));
function aurl(f) { return `audio/${f}?v=${audios.get(f)}`; }
fs.rmSync(path.join(DOCS, 'data'), { recursive: true, force: true });
const curso = { levels: [], model: C.MODEL }, vocab = [];
let nPreg = 0, nPrac = 0;
const TEXTOS = {}; // textos en alemán por nivel, para medir cuántas palabras encuentra el diccionario
const textos = (LEVEL, d) => d.sections.forEach(s => {
  (s.lines || []).forEach(x => TEXTOS[LEVEL].push(x.t)); (s.paras || []).forEach(x => TEXTOS[LEVEL].push(x)); (s.transcript || []).forEach(x => TEXTOS[LEVEL].push(x.t));
});
for (const [LEVEL, files] of Object.entries(FILES)) {
  const lv = LEVEL.toLowerCase(); NIVEL_ACT = LEVEL; TEXTOS[LEVEL] = [];
  fs.mkdirSync(path.join(DOCS, 'data', lv), { recursive: true });
  const lessons = files.flatMap(f => require(path.join(RAIZ, 'fuente', f + '.js'))).map(L => CON_EXP.get(`${LEVEL}-${pad(L.n)}`) || L);
  const nivel = { id: LEVEL, name: NOMBRES[LEVEL], targetH: C.TARGET_H[LEVEL] || 0, lessons: [], audio: [] };
  for (const L of lessons) {
    const d = leccion(LEVEL, L, audios); textos(LEVEL, d);
    fs.writeFileSync(path.join(DOCS, 'data', lv, `L${pad(L.n)}.json`), JSON.stringify(d));
    const preg = d.sections.reduce((t, s) => t + s.questions.filter(q => q.points > 0).length, 0); nPreg += preg;
    const forms = [];
    for (const P of PRACS.filter(p => p.level === LEVEL && p.s === L.n)) {
      const dp = practica(P, audios); textos(LEVEL, dp);
      fs.writeFileSync(path.join(DOCS, 'data', lv, `${P.key}.json`), JSON.stringify(dp));
      const q = dp.sections.reduce((t, s) => t + s.questions.filter(x => x.points > 0).length, 0); nPreg += q; nPrac++;
      dp.sections.forEach(s => s.audio && nivel.audio.push(s.audio));
      forms.push({ p: P.n, key: P.key, title: P.title, pass: dp.pass, questions: q, min: Math.round(C.practiceMinutes(P)) });
    }
    const vid = `video/${lv}/${d.key}.mp4`, hayVid = fs.existsSync(path.join(DOCS, vid));
    const seg = hayVid ? Math.round(duracion(path.join(DOCS, vid))) : 0;
    nivel.lessons.push({ n: L.n, key: d.key, title: d.title, test: d.test, pass: d.pass, questions: preg,
      min: CON_EXP.has(d.key) ? Math.round(C.lessonMinutes(L)) : 0, forms,
      video: hayVid ? { src: vid, poster: fs.existsSync(path.join(DOCS, vid.replace(/mp4$/, 'jpg'))) ? vid.replace(/mp4$/, 'jpg') : null, seg, min: Math.round(C.videoMinutes(seg)) } : null,
      goals: L.goals, hasGram: !!L.gram,
      gram: L.gram ? L.gram.html.filter(l => l.startsWith('#')).map(l => plain(l.slice(1))) : [] });
    d.sections.forEach(s => s.audio && nivel.audio.push(s.audio));
    (L.vocab?.items || []).forEach((it, i) => vocab.push({ id: `${LEVEL}-${pad(L.n)}-${i}`, l: LEVEL, n: L.n,
      de: colorArt(`<b>${it[0]}</b>`, /\(Pl\.\)/.test(it[0])), es: it[1], say: vocabSpeech(it) }));
  }
  nivel.min = nivel.lessons.reduce((t, x) => t + x.min + (x.video ? x.video.min : 0) + x.forms.reduce((a, f) => a + f.min, 0), 0);
  curso.levels.push(nivel);
}
fs.writeFileSync(path.join(DOCS, 'data', 'vocab.json'), JSON.stringify(vocab));

// Diccionario: vocabulario + glosas + tools/dic/*.txt, con las formas conjugadas y declinadas
const dic = dicConstruir({ vocab, glosas: GLOSAS, dir: path.join(RAIZ, 'tools', 'dic') });
fs.writeFileSync(path.join(DOCS, 'data', 'dic.json'), JSON.stringify(dic));
const faltanDic = {};
for (const [LEVEL, ts] of Object.entries(TEXTOS)) {
  let tot = 0, ok = 0; const f = new Map();
  for (const t of ts) for (const w of String(t).replace(/<[^>]+>/g, ' ').match(/\p{L}+(?:-\p{L}+)*/gu) || []) {
    tot++; if (dicBuscar(dic, w)) ok++; else f.set(w, (f.get(w) || 0) + 1);
  }
  faltanDic[LEVEL] = [...f].sort((a, b) => b[1] - a[1]);
  console.log(`Diccionario ${LEVEL}: encuentra ${(100 * ok / Math.max(1, tot)).toFixed(1)} % de las palabras de los textos (${f.size} formas sin entrada)`);
}
fs.writeFileSync(path.join(RAIZ, 'tools', 'dic', 'faltan.json'), JSON.stringify(faltanDic, null, 0));

// Service worker: guarda todo menos los audios (esos se guardan al escucharlos o al descargar un nivel)
const shell = [];
const recorrer = (dir, rel = '') => {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f), r = rel ? rel + '/' + f : f;
    if (fs.statSync(p).isDirectory()) { if (r !== 'audio' && r !== 'video') recorrer(p, r); }
    else if (r !== 'sw.js' && !r.startsWith('.') && r !== 'CNAME') shell.push(r);
  }
};
const hash = crypto.createHash('sha256');
fs.writeFileSync(path.join(DOCS, 'data', 'curso.json'), JSON.stringify(curso));
recorrer(DOCS);
shell.sort();
for (const f of shell) hash.update(f).update(fs.readFileSync(path.join(DOCS, f)));
const version = hash.digest('hex').slice(0, 12);
const plantilla = fs.readFileSync(path.join(RAIZ, 'tools', 'sw.plantilla.js'), 'utf8');
fs.writeFileSync(path.join(DOCS, 'sw.js'), plantilla.replace("'__VERSION__'", JSON.stringify(version)).replace('[/*SHELL*/]', JSON.stringify(['./', ...shell], null, 0)));
for (const l of curso.levels) if (l.targetH) console.log(`${l.id}: ${(l.min / 60).toFixed(1)} h de ${l.targetH} h · ${l.lessons.reduce((t, x) => t + x.forms.length, 0)} prácticas · ${l.lessons.filter(x => x.video).length} videos`);
if (faltan.length) console.log('Prácticas sin audio:', faltan.length, faltan.slice(0, 8).join(', '));
console.log(`Listo: ${nPrac} prácticas, ${curso.levels.length} niveles, ${curso.levels.reduce((t, l) => t + l.lessons.length, 0)} lecciones, ${nPreg} reactivos, ${vocab.length} palabras, ${audios.size} audios. Versión ${version}.`);
