# Aprendiz IA — Ciencia del Energismo (mejora ENE-APRENDIZ)

Respuestas **estrictamente desde los 66 libros** de «01 Biblioteca oficial»,
con IA en vivo (Gemini) redactando solo desde pasajes recuperados y cita
exacta (libro → conferencia/sección → página). Sin respaldo en los libros:
«Información no encontrada en la Biblioteca oficial.» — nunca conocimiento
general (21 reglas del documento «Reglas Aprendiz»).

## Estado (sesión 3, 6 dic 2026)

- [x] Motor de recuperación anclado (`public/js/corpus.js`): chunking,
  índice TF-IDF, búsqueda en toda la Biblioteca, citas con procedencia.
- [x] Agente (`public/js/agent.js`): responde solo con pasajes citados;
  rechazo limpio sin evidencia; prompt Gemini con guardarraíles.
- [x] Backend Express (`server/`): `POST /api/ask`, `GET /health`; Gemini
  real si el env trae `GEMINI_API_KEY` + `GEMINI_MODEL` (nunca en el repo);
  sin pasajes suficientes no se llama al modelo.
- [x] Frontend en español (`public/`): chat + fuentes oficiales gratuitas.
- [x] Tests con corpus sintético de prueba (no doctrinal).
- [x] **Corpus real indexado (sesión 2):** `entregas/ENE-APRENDIZ/66-textos.zip`
  del tablero (11.882.087 bytes, SHA256
  5fe1936375c94820bc1244f5d8da8f0a6ac1ae2ffe2c5e55e41be19fd4ba05bc,
  verificado). 66 archivos; 65 con texto (12.757 páginas físicas separadas
  por form feed, 47.483 pasajes; índice en ~5 s, respuesta ~60 ms).
  `ImitaciondeCristo-TomasdeKempis.txt` viene vacío (190 bytes, solo saltos
  de página) y «Anatomía oculta del Hombre» está duplicado con otro nombre
  (mismo contenido). El cargador separa por página física: la cita lleva
  libro → sección → página real. El corpus NO va en el bundle: el servidor
  lo carga desde `CORPUS_DIR` (el Supervisor lo aporta al desplegar).
- [x] Regresión con corpus real (`scripts/regression.js`): banco de 10
  preguntas + 1 fuera de corpus = 11/11, con citas libro→página y rechazo
  limpio fuera de corpus. Tests unitarios 27/27.
- [x] Bundle para despliegue (sesión 3): `render.yaml`, `.env.example`,
  `LICENSE` MIT, `docs/despliegue.md`, `docs/video-guion.md`; servidor
  verificado en vivo con corpus real (`/health` ok, 12.757 documentos,
  47.483 pasajes, sin clave Gemini responde con pasajes citados).
- [ ] Recuperar el endpoint existente; despliegue (repo, Pages, Render con
  Gemini real + corpus, vídeo) por el Supervisor desde el Asus.

## Correr en local

```bash
node --test "tests/*.test.js"
cd server && npm install && CORPUS_DIR=/ruta/a/los/66-txt npm start
```

Sin corpus, el servicio responde a todo con el rechazo limpio: no inventa.

Fuentes oficiales gratuitas: https://www.cienciadelenergismo.org/biblioteca
y https://www.youtube.com/@CienciadelEnergismo
