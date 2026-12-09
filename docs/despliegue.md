# Despliegue — Aprendiz IA (para el Supervisor, desde el Asus)

Nunca push desde la VM compartida: bundle → scp al Asus → verificar hooks → push desde el Asus.

1. Descomprimir `aprendiz-ia-energismo-bundle.zip` y crear el repo (MIT).
2. GitHub Pages desde la raíz o `public/` según el patrón Aura vigente.
3. Render: servicio web Node con `render.yaml` de este bundle
   (rootDir `server`, `npm install`, `node server.js`).
4. Variables en Render (nunca en el repo ni en el tablero):
   - `GEMINI_API_KEY`: clave Gemini que aporta el Supervisor.
   - `GEMINI_MODEL`: modelo exacto que confirme el Supervisor.
   - `CORPUS_DIR`: carpeta con los TXT de los 66 libros.
5. Corpus: NO va en este bundle. Está en el tablero en
   `entregas/ENE-APRENDIZ/66-textos.zip` (11.882.087 bytes, SHA256
   5fe1936375c94820bc1244f5d8da8f0a6ac1ae2ffe2c5e55e41be19fd4ba05bc).
   Descomprimirlo donde el servidor pueda leerlo y apuntar `CORPUS_DIR`
   a la carpeta de TXT. Decisión del Supervisor: si el corpus puede ir en
   el repo o debe quedar fuera del repo público (derechos de los libros).
   Sin corpus el servicio responde a todo con el rechazo limpio: no inventa.
6. Verificación en vivo antes de promover:
   - `GET /health` responde ok con el nº de documentos del corpus.
   - Banco de 10 preguntas del Supervisor: solo citas de los libros,
     0 respuestas inventadas; fuera de corpus, rechazo limpio.
   - `node scripts/regression.js` con el corpus real: 11/11.
   - Tests: `node --test "tests/*.test.js"`.
7. Vídeo demo <3 min con `docs/video-guion.md`, tras verificar la IA real.

Hallazgos del corpus (sesión 2): `ImitaciondeCristo-TomasdeKempis.txt`
vacío (190 bytes, solo saltos de página); «Anatomía oculta del Hombre»
duplicado con otro nombre (mismo contenido). 65/66 libros con texto,
12.757 páginas físicas, 47.483 pasajes.

## v3 (8 dic 2026, ENE-APRENDIZ-ARREGLO-20261207)

Verificación en vivo del v2: diseño y saludo correctos, pero
«pranayama» respondía pasajes en crudo sin síntesis (Gemini no
respondió: respaldo por reglas) y «capital de Francia» terminaba en
error tras reintentos sin rechazo limpio (daba found:true con solo
«capital» y disparaba Gemini).

Cambios v3: rechazo estricto (2+ términos exigen 2 coincidencias),
stemming -mente/-rse, búsqueda sobre 25 candidatos ordenada por
términos coincidentes, índice invertido, extracto breve centrado en
la frase del término, saludo local instantáneo en el frontend,
timeout Gemini 15 s, prompt con pasajes recortados, logs de
diagnóstico (`gemini no-ok status=… model=…`, `ask ms=… source=…`)
y `/health` expone `geminiModel` (nunca la clave).

Al redesplegar: verificar que `.github/workflows/keep-alive.yml`
quede activo en el repo (ping a /health cada 10 min) y, tras el
despliegue, repetir en vivo: «Hola», «Qué es el pranayama» (debe
empezar con respuesta breve de Gemini, source=gemini en logs) y
«¿Cuál es la capital de Francia?» (rechazo limpio inmediato). Si
pranayama sigue en respaldo por reglas, revisar en logs el status
de Gemini y el modelo de `/health`.


## v4 (9 dic 2026, corrección de David 07:48)

Veredicto de David: genérico, no razona, básico/corto, interfaz aburrida
e ilógico. Diagnóstico del Supervisor: `/health` decía
`gemini:true, gemini-2.0-flash`, pero ese modelo devuelve 404 al
llamarlo; sin Gemini caía al respaldo y pegaba pasajes en crudo.

Cambios v4:
- Modelo efectivo en código: si `GEMINI_MODEL` falta o es
  `gemini-2.0-flash` (muerto), se usa `gemini-flash-lite-latest`
  aunque el env de Render no se toque; si el modelo configurado
  falla, reintento único con el verificado antes del respaldo.
  `/health` expone `geminiModel` efectivo y `geminiModelConfigured`.
  En Render poner igualmente `GEMINI_MODEL=gemini-flash-lite-latest`.
  La clave «Gemini API Key APRENDIZ» ya existe: no crear otra.
- Prompt de razonamiento: descarta pasajes que no responden, respuesta
  completa y estructurada (220-380 palabras), listas con viñetas solo
  desde los pasajes, cita en línea por afirmación, rechazo exacto si
  no está en los libros. 4 pasajes de evidencia, `maxOutputTokens` 900.
- Interfaz: síntesis primero con párrafos/viñetas, «Citas y pasajes»
  plegable (<details>) con cita y extracto, spinner + «Despertando el
  servidor…» y reintento visible, móvil primero.

Despliegue v4 (Supervisor/Asus): copiar el bundle COMPLETO al repo
backend —incluidos `public/js/agent.js`, `public/js/chat.js`,
`public/js/corpus.js` y `server/handlers.js` (en v3 quedaron archivos
v2 en el backend y el despliegue fue parcial)— y el frontend a Pages.
Verificación 3/3 en vivo antes de cerrar: «Hola» (saludo con guía),
«¿Qué es el pranayama?» (síntesis estructurada + citas plegables,
`source=gemini` en logs) y «¿Cuál es la capital de Francia?»
(rechazo limpio sin pasajes). No se cierra hasta ver síntesis + citas
en vivo y que David lo pruebe en el teléfono.
