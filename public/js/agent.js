// Agente Aprendiz por reglas (respaldo): responde SOLO con pasajes
// recuperados y su cita exacta. Sin evidencia: rechazo limpio (reglas 1,
// 2, 9, 16 y 21 del documento «Reglas Aprendiz»). Con backend + Gemini,
// el servidor redacta SOLO desde los pasajes recuperados.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./corpus.js'));
  else root.APRENDIZ = factory(root.CORPUS);
})(typeof self !== 'undefined' ? self : this, function (CORPUS) {
  'use strict';

  var SOURCES = {
    biblioteca: 'https://www.cienciadelenergismo.org/biblioteca',
    videoteca: 'https://www.youtube.com/@CienciadelEnergismo'
  };

  function answer(index, question, options) {
    options = options || {};
    var results = CORPUS.search(index, question, options);
    // Evidencia suficiente: al menos un pasaje que cubra parte real de la
    // pregunta; si no, rechazo sin rellenar con conocimiento general.
    var strong = results.filter(function (r) { return r.coverage >= 0.34; });
    if (!strong.length) {
      return {
        found: false,
        reply: CORPUS.REJECTION + ' No encontré la respuesta en la Biblioteca oficial. ' +
          'Puedes consultar las fuentes oficiales gratuitas: Biblioteca ' + SOURCES.biblioteca +
          ' y Videoteca ' + SOURCES.videoteca + '.',
        citations: [], passages: [], source: 'rules'
      };
    }
    var top = strong.slice(0, options.maxPassages || 3);
    var lines = top.map(function (r) {
      return '«' + r.passage.text.trim() + '»\n— ' + CORPUS.citation(r.passage);
    });
    return {
      found: true,
      reply: lines.join('\n\n') +
        '\n\nSeguir aprendiendo / Ver fuente: ' + SOURCES.biblioteca,
      citations: top.map(function (r) { return CORPUS.citation(r.passage); }),
      passages: top.map(function (r) {
        return { docId: r.passage.docId, title: r.passage.title, section: r.passage.section, page: r.passage.page, text: r.passage.text, score: r.score };
      }),
      source: 'rules'
    };
  }

  // Prompt para Gemini: redacta SOLO desde los pasajes, con citas; si los
  // pasajes no responden, debe decir que no está en los libros.
  function geminiPrompt(passages) {
    var evidence = passages.map(function (p, i) {
      return '[' + (i + 1) + '] ' + CORPUS.citation(p) + '\n' + p.text;
    }).join('\n\n');
    return [
      'Eres el Aprendiz IA de Ciencia del Energismo. Informas, nunca convences ni ruegas.',
      'Responde ÚNICAMENTE desde los pasajes de la Biblioteca oficial que siguen. Nada de conocimiento general ni información externa.',
      'Cada afirmación lleva su cita exacta: libro → conferencia/sección → página, tal como viene en el pasaje. No inventes páginas.',
      'Si los pasajes no responden la pregunta, di exactamente: «Información no encontrada en la Biblioteca oficial.»',
      'Mantén la terminología de la fuente; no presentes inferencias propias como afirmaciones de la Ciencia del Energismo.',
      'Español sencillo: respuesta corta primero, detalle después, y un siguiente paso práctico (qué leer o practicar) solo si los pasajes lo respaldan.',
      'Cierra con «Seguir aprendiendo / Ver fuente: ' + SOURCES.biblioteca + '».',
      '',
      'PASAJES:',
      evidence || '(sin pasajes: debes rechazar)'
    ].join('\n');
  }

  return { answer: answer, geminiPrompt: geminiPrompt, SOURCES: SOURCES };
});
