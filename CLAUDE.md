# Deutsch A1–C2 — instrucciones para Claude

## Qué es
Sitio para que **el propio maestro** practique alemán desde cualquier lugar (celular y
computadora, también sin internet). Es el curso A1–C2 que está en el Banco de EduOffline
(`../EduPlay/V17Refactorizado/contenido/Cursos/Deutsch`), convertido en sitio estático.
Idioma de la interfaz: español (México, punto decimal). No es para alumnos.

## Decisiones (22 de diciembre de 2026)
- **GitHub Pages, gratis.** Repositorio público `luisaguirred/deutsch-kurs`; Pages publica
  `docs/` de `main` en https://luisaguirred.github.io/deutsch-kurs/. El maestro aceptó que el
  curso sea público (su avance no lo es).
- **Avance:** en el navegador (`localStorage`, clave `dk-avance-v1`) y, si pega un token de
  GitHub con permiso `gist`, se sincroniza con un **Gist secreto** (`avance.json`, descripción
  «Deutsch A1–C2 · avance (no borrar)»). Mezcla por registro: gana el más reciente (`t`); la
  mejor calificación y los intentos nunca bajan. Código en `docs/js/sync.js`.
- **PWA:** `docs/sw.js` (lo genera el build desde `tools/sw.plantilla.js`) guarda el sitio y las
  78 lecciones al instalar; los audios se guardan al escucharlos o con «Descargar» en Ajustes
  (con soporte de peticiones Range para que el audio funcione sin internet).
- **Lecciones estilo formulario de EduOffline:** secciones Ziele → Wortschatz → Dialog →
  Grammatik → Übungen → Lesen → Hören (→ Schreiben en el examen), reactivos mezclados, 100
  puntos por lección (unir columnas vale 2), crédito parcial en «unir» y «varias», intentos
  ilimitados, revisión con respuestas correctas. Aprobar: 80 % lección, 60 % examen.
- Extras: índice de **Gramática** para leer sin hacer la lección; **Tarjetas** de vocabulario
  con repetición espaciada (cajas 0, 1, 3, 7, 14, 30, 60, 120 días) y voz del navegador.
- Sin bibliotecas ni CDN; sin emojis en la interfaz.

## Cómo se actualiza
    node tools/importar.mjs     # copia fuentes (fuente/) y audios (64 kb/s mono) desde EduOffline
    node tools/build.mjs        # genera docs/data/*, docs/sw.js (versión = hash del contenido)
    python3 -m http.server 8090 -d docs &   # y luego:
    node tools/probar.cjs       # contesta bien las 78 lecciones en Chromium: deben dar 100 %
    TOKEN=$(gh auth token) node tools/probar-sync.cjs   # prueba el Gist (crea uno y lo borra)
`docs/data/` y `docs/sw.js` se regeneran completos: no editarlos a mano. La fuente de verdad
del contenido es EduOffline; si se corrige una lección allá, reimportar.
