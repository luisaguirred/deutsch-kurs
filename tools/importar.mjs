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
console.log('Fuentes copiadas:', FUENTES.length);

const trabajos = [];
for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
  const dir = path.join(EDU, 'uploads', 'deutsch-' + lv);
  if (!fs.existsSync(dir)) continue;
  const out = path.join(RAIZ, 'docs', 'audio', lv);
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(dir).filter(f => /^L\d\d-[a-z]+\.mp3$/.test(f))) {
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
console.log('Listo. Ahora: node tools/build.mjs');
