// Diccionario del curso (lo usa build.mjs).
// Entradas: el vocabulario de las lecciones, las palabras con glosa {palabra|significado} de los textos y los
// archivos tools/dic/*.txt (palabras de uso diario y las que faltaban en los textos).
// Para que al tocar una palabra conjugada o declinada se encuentre su entrada («wohnst» → wohnen,
// «Äpfel» → Apfel), se generan las formas regulares de cada entrada y se suman las irregulares de los .txt.
// Salida: { e: [[alemán, español, nivel], ...], f: { forma: [índices] } }.
import fs from 'node:fs';
import path from 'node:path';

const ART = /^(der|die|das|ein|eine)\s+/;
const PREF = ['zurück', 'zusammen', 'weiter', 'fern', 'fest', 'statt', 'teil', 'kennen', 'spazieren', 'vorbei', 'heraus', 'herein', 'hin', 'her',
  'an', 'auf', 'aus', 'ab', 'bei', 'ein', 'mit', 'nach', 'vor', 'weg', 'zu', 'los', 'um', 'durch', 'über', 'unter', 'wieder'];
const UNTRENN = /^(be|ge|er|ver|zer|ent|emp|miss|über|unter|wider|hinter)/;
const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const deUml = s => s.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/Ä/g, 'A').replace(/Ö/g, 'O').replace(/Ü/g, 'U');
const umlaut = w => { // umlaut en la última vocal (Apfel → Äpfel, Buch → Büch)
  const m = /^(.*?)(au|a|o|u)([^aeiouäöü]*(?:el|er|en)?[^aeiouäöü]*)$/i.exec(w);
  if (!m) return w;
  const u = { a: 'ä', o: 'ö', u: 'ü', au: 'äu', A: 'Ä', O: 'Ö', U: 'Ü', Au: 'Äu' }[m[2]];
  return u ? m[1] + u + m[3] : w;
};

// «der Tisch, -e» → { head:'Tisch', pl:['Tische'] }; «der Stuhl, -¨e» → Stühle; «der Computer, -» → Computer
function sustantivo(txt) {
  const m = /^(?:der|die|das)\s+(\p{Lu}[\p{L}-]*)(?:\s*,\s*(-?¨?-?[\p{L}()]*|-))?/u.exec(txt);
  if (!m) return null;
  const head = m[1], n = m[2], pl = [];
  if (n != null) {
    let base = head, suf = n.replace(/^-/, '');
    if (/^[A-ZÄÖÜ]/.test(suf)) { pl.push(suf); return { head, pl }; } // plural irregular escrito completo: «die Praxis, Praxen»
    if (suf.includes('¨')) { base = umlaut(head); suf = suf.replace(/¨-?/, ''); }
    if (/^\(e\)n$/.test(suf)) pl.push(base + 'n', base + 'en'); else pl.push(base + suf);
  }
  return { head, pl };
}

function formasVerbo(inf) {
  let pre = '', base = inf;
  for (const p of PREF) if (inf.startsWith(p) && inf.length > p.length + 3 && !UNTRENN.test(inf)) { pre = p; base = inf.slice(p.length); break; }
  const st = base.endsWith('eln') || base.endsWith('ern') ? base.slice(0, -1) : base.endsWith('en') ? base.slice(0, -2) : base.endsWith('n') ? base.slice(0, -1) : null;
  if (!st) return [[inf, 8]];
  const e = /[td]$|[^aeioulrhmn][mn]$/.test(st) ? 'e' : '';
  const pres = [st, st + 'e', st + (/[sßzx]$/.test(st) ? 't' : e + 'st'), st + e + 't', base, st + 'te', st + 'test', st + 'ten', st + 'tet', st + e + 'te', st + e + 'ten'];
  // con verbo separable, las formas sin prefijo («steht» de aufstehen) van con prioridad baja: primero el verbo simple
  const r = new Map([[inf, 8]]);
  for (const f of pres) { if (pre) { r.set(pre + f, 5); if (!r.has(f)) r.set(f, 2); } else if (!r.has(f)) r.set(f, 5); }
  const part = (UNTRENN.test(base) || /ieren$/.test(base) ? '' : 'ge') + st + e + 't';
  r.set(pre + part, 5);
  r.set(pre + 'zu' + base, 4);
  return [...r];
}

const formasAdj = w => [w, w + 'e', w + 'en', w + 'er', w + 'es', w + 'em', w + 'ere', w + 'eren', w + 'erer', w + 'eres', w + 'erem', w + 'ste', w + 'sten', w + 'ster', w + 'stes', w + 'stem'];

// Lee los .txt: «lema = significado · forma1, forma2» (las formas son irregulares: ging, gegangen…)
function leerTxt(dir) {
  const r = [];
  if (!fs.existsSync(dir)) return r;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) {
    const nivel = (/^(a1|a2|b1|b2|c1|c2)/i.exec(f) || [, ''])[1].toUpperCase();
    for (const raw of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      const l = raw.trim(); if (!l || l.startsWith('#')) continue;
      const m = /^(.+?)\s+=\s+(.+?)(?:\s+·\s+(.+))?$/.exec(l);
      if (!m) throw new Error(`${f}: línea sin «=»: ${l}`);
      r.push({ de: m[1].trim(), es: m[2].trim(), l: nivel, irr: m[3] ? m[3].split(',').map(x => x.trim()).filter(Boolean) : [] });
    }
  }
  return r;
}

// Números escritos con letra: 0–999 999 («fünfundzwanzig», «einhundertsechzig», «Sechshundertfünfzig»)
const U = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const D = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
function n2w(n, ein = false) {
  if (n < 20) return n === 1 && ein ? 'ein' : U[n];
  if (n < 100) return (n % 10 ? (n % 10 === 1 ? 'ein' : U[n % 10]) + 'und' : '') + D[Math.floor(n / 10)];
  if (n < 1000) return (Math.floor(n / 100) === 1 ? 'ein' : U[Math.floor(n / 100)]) + 'hundert' + (n % 100 ? n2w(n % 100) : '');
  return n2w(Math.floor(n / 1000), true) + 'tausend' + (n % 1000 ? n2w(n % 1000) : '');
}
export function numero(w) {
  const x = w.toLowerCase();
  if (!/^(null|ein|zwei|drei|vier|fünf|sechs|sieb|acht|neun|zehn|elf|zwölf|zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig|hundert|tausend)/.test(x)) return null;
  const m = /^(.*?)(tausend)(.*)$/.exec(x);
  const menor = s => { if (s === '') return 0; if (s === 'hundert') return 100; for (let n = 0; n < 1000; n++) if (n2w(n) === s || (n >= 100 && n < 200 && 'hundert' + (n % 100 ? n2w(n % 100) : '') === s)) return n; return null; };
  if (m) { const a = m[1] === '' || m[1] === 'ein' ? 1 : menor(m[1]), b = menor(m[3]); return a != null && b != null ? a * 1000 + b : null; }
  return menor(x);
}
const ORD = n => n === 1 ? 'erste' : n === 3 ? 'dritte' : n === 7 ? 'siebte' : n === 8 ? 'achte' : (n < 20 ? U[n] + 'te' : n2w(n) + 'ste');

export function construir({ vocab, glosas, dir }) {
  const E = [], idx = new Map();
  const agregar = (de, es, l, irr = [], prio = 1) => {
    const k = de + '\u0001' + es;
    if (idx.has(k)) return;
    idx.set(k, E.length); E.push({ de, es, l, irr, prio });
  };
  for (const x of leerTxt(dir)) agregar(x.de, x.es, x.l, x.irr, 2);
  for (const v of vocab) agregar(plain(v.de), v.es, v.l, [], 1);
  for (const g of glosas) agregar(g.de, g.es, g.l, [], 0);

  const F = new Map(); // forma → Map(índice → prioridad)
  const P = new Map(); // palabra (minúsculas) → frases que la contienen
  const frase = (x, i) => { x = x.replace(/[^\p{L}-]/gu, '').toLowerCase(); if (x.length < 2) return; if (!P.has(x)) P.set(x, []); if (!P.get(x).includes(i)) P.get(x).push(i); };
  const pon = (forma, i, p) => {
    forma = forma.trim(); if (!forma || /\s/.test(forma)) return;
    if (!F.has(forma)) F.set(forma, new Map());
    const m = F.get(forma); if (!m.has(i) || m.get(i) < p) m.set(i, p);
  };
  E.forEach((x, i) => {
    const de = x.de.replace(/\s*\((Pl|Sg)\.\)/g, '').replace(/\s*\+\s*(Akk|Dat|Gen|Inf)\.?/g, '');
    const glosa = x.prio === 0;
    for (const f of x.irr) pon(f, i, 9);
    // varias formas en una entrada: «der Herr / die Frau», «elf, zwölf, dreizehn», «gern / lieber / am liebsten»
    const partes = de.split(/\s*[\/;]\s*|\s+—\s+/).flatMap(p => /^(der|die|das)\s/.test(p) && /,\s*-/.test(p) ? [p] : p.split(/\s*,\s*/));
    for (let p of partes) {
      p = p.replace(/[!?.¡¿…]+/g, '').trim(); if (!p) continue;
      const s = sustantivo(p);
      if (s) {
        pon(s.head, i, 8); pon(s.head + 's', i, 4); pon(s.head + 'es', i, 3); pon(s.head + 'n', i, 3);
        for (const q of s.pl) { pon(q, i, 7); if (!/[ns]$/.test(q)) pon(q + 'n', i, 6); }
        continue;
      }
      const w = p.replace(/^sich\s+/, '').replace(ART, '');
      if (/\s/.test(w)) {
        const t = w.split(/\s+/);
        // «wohnen in», «sich freuen auf», «Angst haben vor»: el verbo de la frase se conjuga
        const v = t.find((x, j) => /^[a-zäöüß]+(en|ern|eln)$/.test(x) && x.length > 3 && (j === 0 || j === t.length - 1 || t.length <= 3));
        if (v && !glosa && t.length <= 4) formasVerbo(v).forEach(([f, p]) => pon(f, i, Math.min(p, 6) - 1));
        for (const x of t) frase(x, i); // la frase aparece aparte («En frases») al tocar cualquiera de sus palabras
        continue;
      }
      pon(w, i, glosa ? 9 : 8);
      if (glosa) continue; // la glosa ya es la forma tal como aparece en el texto
      if (/^[a-zäöüß]/.test(w) && /(en|ern|eln)$/.test(w) && w.length > 3) {
        formasVerbo(w).forEach(([f, p]) => pon(f, i, p));
        formasAdj(w).forEach(f => pon(f, i, 2)); // golden, eigen, offen: también como adjetivo
      }
      else if (/^[a-zäöüß]/.test(w) && w.length > 2) formasAdj(w).forEach(f => pon(f, i, f === w ? 8 : 4));
      else if (/^[A-ZÄÖÜ]/.test(w)) { pon(w + 's', i, 3); pon(w + 'n', i, 3); }
    }
  });
  // ordinales 1.–31. (fechas): erste, zweiten, dritter, fünfter…
  for (let n = 1; n <= 31; n++) {
    const o = ORD(n), i = E.length; E.push({ de: o + 'r, ' + o, es: `${n}.º (ordinal: el ${n})`, l: 'A1', irr: [], prio: 1 });
    for (const s of ['', 'r', 'n', 's', 'm']) pon(o + s, i, 6);
  }
  const f = {};
  for (const [forma, m] of F) {
    f[forma] = [...m].sort((a, b) => b[1] - a[1] || E[a[0]].prio - E[b[0]].prio).slice(0, 4).map(x => x[0]);
  }
  const pp = {};
  for (const [x, is] of P) pp[x] = is.sort((a, b) => E[a].de.length - E[b].de.length).slice(0, 6);
  return { e: E.map(x => [x.de, x.es, x.l]), f, p: pp };
}

// Busca una palabra tal como aparece en un texto (mayúscula al inicio de oración, etc.)
// Busca una palabra tal como aparece en un texto. Devuelve:
//   { i: [entradas] }  ·  { n: 25 } (número con letra)  ·  { c: [[parte, [entradas]], ...] } (compuesto)  ·  null
// La misma lógica está en docs/js/app.js (buscarPalabra): si cambias una, cambia la otra.
const directo = (dic, w) => {
  const r = [];
  for (const c of [w, w.toLowerCase(), w[0].toUpperCase() + w.slice(1).toLowerCase()]) for (const i of dic.f[c] || []) if (!r.includes(i)) r.push(i);
  return r;
};
function compuesto(dic, w, prof = 0) {
  // Tomatensuppe → Tomate(n) + Suppe; Winterschlussverkauf → Winter + Schluss + Verkauf
  for (let k = 3; k <= w.length - 3; k++) {
    const cola = w.slice(k), cabeza = w.slice(0, k);
    let t = directo(dic, cola[0].toUpperCase() + cola.slice(1)).length ? [[cola, directo(dic, cola[0].toUpperCase() + cola.slice(1))]] : null;
    if (!t && prof < 2) { const c = compuesto(dic, cola[0].toUpperCase() + cola.slice(1), prof + 1); if (c) t = c; }
    if (!t) continue;
    for (const h of [cabeza, cabeza.replace(/s$/, ''), cabeza.replace(/en$/, ''), cabeza.replace(/n$/, ''), cabeza.replace(/es$/, ''), cabeza.replace(/er$/, ''), cabeza + 'e']) {
      if (h.length < 3) continue;
      const i = directo(dic, h);
      if (i.length) return [[cabeza, i], ...t];
    }
  }
  // nombres de calles y plazas: Oranienstraße → «Oranien» + Straße
  if (prof === 0) for (const t of ['straße', 'platz', 'allee', 'weg', 'markt', 'park']) if (w.toLowerCase().endsWith(t) && w.length > t.length + 2) {
    const c = w.slice(-t.length), i = directo(dic, c[0].toUpperCase() + c.slice(1));
    if (i.length) return [[w.slice(0, -t.length), []], [c, i]];
  }
  return null;
}
export function buscar(dic, w) {
  if (!w) return null;
  if (w.includes('-')) { // U-Bahn, T-Shirt: completa; si no, la última parte
    const r = directo(dic, w); if (r.length) return { i: r };
    const ps = w.split('-').filter(x => x.length > 1);
    return ps.length ? buscar(dic, ps[ps.length - 1]) : null;
  }
  const r = directo(dic, w); if (r.length) return { i: r };
  const n = numero(w); if (n != null) return { n };
  if (w.length >= 7) { const c = compuesto(dic, w); if (c) return { c }; }
  const fr = dic.p[w.toLowerCase()]; if (fr) return { i: fr };
  return null;
}
