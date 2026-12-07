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
