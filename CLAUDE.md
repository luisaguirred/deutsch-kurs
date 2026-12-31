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

## Meta B2–C1 en 2027 (pedido del 29 de diciembre de 2026)
El maestro quiere llegar a B2–C1 en 2027. Se agrega, **nivel por nivel** («termina todo A1 primero
y luego todo A2 y así»), lo mismo que en el sitio english-everyday:
- **Prácticas** por lección (`practice/<nivel>-lNN.js` en EduOffline; 4 por lección en A1, de
  unas 1.7 h cada una): lectura, audio (ElevenLabs; el maestro pidió cambiar Piper), ejercicios, escritura y expresión oral. Se
  aprueban con 70 %. Ruta `#/practica/A1/5/2`, datos `docs/data/a1/A1-05-P2.json`; su registro en el
  avance es uno más (`A1-05-P2`) en `dk-avance-v1`, así que el Gist no cambia.
- **Explicación de cada reactivo** (lecciones y prácticas), visible al revisar si te equivocaste.
- **Horas del MCER** por nivel (meta A1 100, A2 100, B1 200, B2 200, C1 200) con el modelo de
  tiempo de `course.js` (vista `#/horas`). Cuentan lecciones y prácticas aprobadas y videos vistos.
- **Un video corto por lección** (`docs/video/<nivel>/A1-05.mp4`, en A1–A2 narración en español
  con ejemplos en alemán; de B1 en adelante todo en alemán). Visto = llegar al final o el botón;
  se guarda como registro `A1-05-V`. Los videos no se guardan sin internet (pesan mucho).
- **Plan 2027** (`#/plan`): 52 semanas desde el 4 de enero de 2027, cada nivel ocupa las semanas
  que le tocan según sus horas; la semana actual aparece en el inicio.
- Estado: A1 completo (48 prácticas, 12 videos, 104 h). A2–C1: solo lecciones por ahora.
- C2 se queda como estaba (solo lecciones, sin horas).
- Límite de GitHub Pages: 1 GB por sitio. Los videos de A1 pesan unos 2 MB cada uno.

## Cómo se actualiza
    # en EduOffline (contenido/Cursos/Deutsch): audios de prácticas y videos, si cambiaron
    node tools/practice_audio_el.js A1   # escuchas de las prácticas con ElevenLabs (Piper se oía mal; 30-dic-2026)
    node tools/video.js A1      # guiones en video/a1.js → video/a1/A1-NN.mp4 (Kokoro + Piper + VAAPI)
    # aquí:
    node tools/importar.mjs     # copia fuentes (fuente/: lecciones, course.js, explain/, practice/),
                                # audios (64 kb/s mono) y videos desde EduOffline
    node tools/build.mjs        # genera docs/data/*, docs/sw.js (versión = hash del contenido)
    python3 -m http.server 8090 -d docs &   # y luego:
    node tools/probar.cjs       # contesta bien lecciones y prácticas en Chromium (100 %) y revisa
                                # que cada error muestre su explicación; acepta filtros: A1 A2-03
    TOKEN=$(gh auth token) node tools/probar-sync.cjs   # prueba el Gist (crea uno y lo borra)
`docs/data/` y `docs/sw.js` se regeneran completos: no editarlos a mano. La fuente de verdad
del contenido es EduOffline; si se corrige una lección allá, reimportar.

## Audios con versión
Cada audio se publica como `audio/a1/X.mp3?v=<md5 de 8>` (lo pone build.mjs). El service worker guarda
por dirección completa y borra la versión anterior del mismo archivo; al activarse borra los audios
guardados sin `?v=`. Así, regenerar un audio llega a quien ya lo tenía guardado.

## Diccionario (30-dic-2026)
- `#/diccionario[/palabra]`: busca en alemán (también formas conjugadas/declinadas) o en español, con filtro por nivel.
  En la computadora está en el menú; en el celular, como botón en la barra de arriba (la de abajo ya tiene 5).
- En lecciones y prácticas, tocar cualquier palabra en alemán (diálogos, lecturas, transcripciones, enunciados,
  gramática) abre un globo con su significado, su pronunciación y las frases del curso que la contienen; si la
  frase está en ese mismo texto («Guten Tag», «es gibt») sale primero. En zonas mixtas (gramática, enunciados)
  solo se abre si la palabra está en el diccionario.
- Datos: `docs/data/dic.json` lo arma `tools/diccionario.mjs` desde el vocabulario, las glosas {palabra|significado}
  y `tools/dic/*.txt` («lema = significado · formas irregulares»; sustantivos con plural «der Tag, -e»).
  Genera las formas regulares, reconoce números con letra y palabras compuestas (Tomatensuppe = Tomate + Suppe).
- `buscarPalabra` en `docs/js/app.js` repite la lógica de `buscar()` de `tools/diccionario.mjs`: cambiar las dos.
- build.mjs imprime cuánto cubre por nivel y deja la lista de formas sin entrada en `tools/dic/faltan.json`
  (no se sube). A1 cubre 98.7 % (lo que falta son nombres y letras sueltas). Al hacer A2, B1… agregar
  `tools/dic/a2-textos.txt`, etc., con lo que salga en `faltan.json`.
