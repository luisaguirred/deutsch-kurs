// Copia el curso desde EduOffline: las fuentes de las lecciones (fuente/) y los
// audios (docs/audio/<nivel>/), recomprimidos a 64 kb/s mono para que el sitio pese
// la mitad. Solo vuelve a convertir los audios que cambiaron.
//   node tools/importar.mjs [ruta de EduOffline]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDU = path.resolve(process.argv[2] || path.join(RAIZ, '..', 'EduPlay', 'V17Refactorizado'));
const SRC = path.join(EDU, 'contenido', 'Cursos', 'Deutsch');
if (!fs.existsSync(SRC)) { console.error('No encuentro el curso en', SRC); process.exit(1); }

const FUENTES = ['h', 'l1', 'l2', 'l3', 'l4', 'a2-1', 'a2-2', 'a2-3', 'b1-1', 'b1-2', 'b1-3',
  'b2-1', 'b2-2', 'b2-3', 'c1-1', 'c1-2', 'c1-3', 'c2-1', 'c2-2', 'c2-3'];
fs.mkdirSync(path.join(RAIZ, 'fuente'), { recursive: true });
for (const f of FUENTES) fs.copyFileSync(path.join(SRC, f + '.js'), path.join(RAIZ, 'fuente', f + '.js'));
// Modelo de horas, explicaciones de cada reactivo y prácticas (plan B2–C1 2027)
let extra = 0;
for (const f of ['course.js', 'ph.js']) { fs.copyFileSync(path.join(SRC, f), path.join(RAIZ, 'fuente', f)); extra++; }
for (const dir of ['explain', 'practice']) {
  fs.rmSync(path.join(RAIZ, 'fuente', dir), { recursive: true, force: true });
  fs.mkdirSync(path.join(RAIZ, 'fuente', dir), { recursive: true });
  if (fs.existsSync(path.join(SRC, dir))) for (const f of fs.readdirSync(path.join(SRC, dir)).filter(f => f.endsWith('.js'))) {
    fs.copyFileSync(path.join(SRC, dir, f), path.join(RAIZ, 'fuente', dir, f)); extra++;
  }
}
console.log('Fuentes copiadas:', FUENTES.length + extra);

const trabajos = [];
for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
  const dir = path.join(EDU, 'uploads', 'deutsch-' + lv);
  if (!fs.existsSync(dir)) continue;
  const out = path.join(RAIZ, 'docs', 'audio', lv);
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(dir).filter(f => /^(L\d\d-[a-z]+|[ABC][12]-\d\d-P\d(-\d)?)\.mp3$/.test(f))) {
    const s = path.join(dir, f), d = path.join(out, f);
    if (fs.existsSync(d) && fs.statSync(d).mtimeMs >= fs.statSync(s).mtimeMs) continue;
    trabajos.push([s, d]);
  }
}
console.log('Audios por convertir:', trabajos.length);

const convertir = ([s, d]) => new Promise((ok, mal) => {
  const p = spawn('ffmpeg', ['-v', 'error', '-y', '-i', s, '-ac', '1', '-ar', '44100', '-b:a', '64k', '-map_metadata', '-1', d]);
  p.on('exit', c => c === 0 ? ok() : mal(new Error('ffmpeg falló con ' + s)));
});
let i = 0, hechos = 0;
await Promise.all(Array.from({ length: Math.max(2, os.cpus().length) }, async () => {
  while (i < trabajos.length) { await convertir(trabajos[i++]); if (++hechos % 20 === 0) console.log(hechos, '/', trabajos.length); }
}));
// Videos por lección (contenido/Cursos/Deutsch/video/<nivel>/A1-01.mp4): se copian tal cual
let nv = 0;
for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1']) {
  const dir = path.join(SRC, 'video', lv);
  if (!fs.existsSync(dir)) continue;
  const out = path.join(RAIZ, 'docs', 'video', lv); fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(dir).filter(f => /^[ABC][12]-\d\d\.(mp4|jpg)$/.test(f))) {
    const s = path.join(dir, f), d = path.join(out, f);
    if (fs.existsSync(d) && fs.statSync(d).mtimeMs >= fs.statSync(s).mtimeMs) continue;
    fs.copyFileSync(s, d); nv++;
  }
}
console.log('Videos copiados:', nv);
console.log('Listo. Ahora: node tools/build.mjs');
