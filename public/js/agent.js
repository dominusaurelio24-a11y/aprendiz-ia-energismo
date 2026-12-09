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

  var GREETINGS = ['hola','buenas','buenos dias','buenas tardes','buenas noches','saludos','hey','que tal','gracias','muchas gracias','ok','vale','adios','hasta luego','quien eres','que eres','que puedes hacer','como funcionas','ayuda'];
  function isGreeting(question) {
    var q = CORPUS.normalize(question).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    return GREETINGS.indexOf(q) !== -1;
  }
  function excerpt(text, max) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    var cut = t.slice(0, max);
    var dot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '));
    if (dot > max * 0.5) return cut.slice(0, dot + 1);
    return cut.slice(0, cut.lastIndexOf(' ')) + '…';
  }

  // Extracto centrado en la frase que contiene un término de la pregunta:
  // nunca empieza a mitad de frase ni es un muro de pasaje en crudo.
  function excerptAround(text, terms, max) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    var sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
    var hit = -1;
    for (var i = 0; i < sentences.length && hit < 0; i++) {
      var norm = CORPUS.normalize(sentences[i]);
      for (var j = 0; j < terms.length; j++) {
        if (norm.indexOf(terms[j]) !== -1) { hit = i; break; }
      }
    }
    if (hit < 0) return excerpt(clean, max);
    var out = sentences[hit];
    while (out.length < max && hit + 1 < sentences.length &&
           out.length + 1 + sentences[hit + 1].length <= max) {
      hit += 1; out += ' ' + sentences[hit];
    }
    return excerpt(out, max);
  }


  // v5: interpretación previa de la pregunta. Guía la búsqueda (términos
  // y sinónimos lingüísticos, nunca doctrina nueva) y la estructura de
  // la respuesta. Si es ambigua, la interpretación se dice en breve.
  var SYNONYMS = {
    alimentos: ['alimentacion', 'comida', 'dieta'], alimento: ['alimentacion'],
    comer: ['alimentacion', 'alimentos'], comida: ['alimentacion', 'alimentos'],
    dormir: ['sueno', 'descanso'], sueno: ['dormir'],
    miedo: ['temor'], temor: ['miedo'],
    sanar: ['salud', 'curacion'], curar: ['salud'],
    dinero: ['prosperidad', 'abundancia'],
    proteccion: ['protegerse', 'defensa'], protegerse: ['proteccion'],
    practicar: ['practica', 'ejercicio'], practica: ['ejercicio']
  };
  var AMBIGUOUS = ['capital', 'energia', 'luz', 'camino', 'trabajo', 'cuerpo', 'mente', 'espiritu', 'alma', 'poder', 'fuerza'];
  function interpretQuestion(question) {
    var raw = String(question || '').trim();
    var q = CORPUS.normalize(raw).replace(/^[^a-z0-9]+/, '');
    var terms = Array.from(new Set(CORPUS.tokenize(raw)));
    var intent = 'explicacion';
    if (/^(que|qué) es\b/.test(q) || /\bque significa\b/.test(q)) intent = 'definicion';
    else if (/\b(cuales|que alimentos|que cosas|lista|enumera)\b/.test(q)) intent = 'lista';
    else if (/\bcomo\b/.test(q)) intent = 'practica';
    else if (/\bpor que\b/.test(q) || /\bpara que\b/.test(q)) intent = 'razon';
    else if (/\b(donde|cuando|quien)\b/.test(q)) intent = 'dato';
    else if (/\b(diferencia|relacion|relacionan|conecta)\b/.test(q)) intent = 'relacion';
    var expanded = terms.slice();
    terms.forEach(function (t) {
      (Object.prototype.hasOwnProperty.call(SYNONYMS, t) ? SYNONYMS[t] : []).forEach(function (x) { if (expanded.indexOf(x) < 0) expanded.push(x); });
    });
    var ambiguousTerms = terms.filter(function (t) { return AMBIGUOUS.indexOf(t) !== -1; });
    var ambiguous = ambiguousTerms.length > 0 && terms.length <= 3;
    var labels = { definicion: 'una definición y su sentido en las enseñanzas',
      lista: 'una lista completa de elementos según los libros',
      practica: 'cómo se hace o se practica según los libros',
      razon: 'la razón o finalidad según los libros',
      dato: 'un dato concreto según los libros',
      relacion: 'la relación entre los conceptos según los libros',
      explicacion: 'una explicación desarrollada según los libros' };
    return { intent: intent, terms: terms, searchTerms: expanded,
      ambiguous: ambiguous, ambiguousTerms: ambiguousTerms,
      summary: 'Entiendo que preguntas por ' + labels[intent] +
        (terms.length ? ' sobre: ' + terms.join(', ') : '') + '.' };
  }
  function countWords(text) {
    return String(text || '').trim().split(/\s+/).filter(Boolean).length;
  }
  // v5: v4 salía corta (76-92 palabras). Si Gemini responde por debajo
  // del mínimo y no es un rechazo, el servidor pide una expansión.
  function needsExpansion(text) {
    var t = String(text || '').trim();
    if (!t || t.indexOf('Información no encontrada') === 0) return false;
    return countWords(t) < 200;
  }

  function answer(index, question, options) {
    options = options || {};
    if (isGreeting(question)) {
      return { found: false, kind: 'greeting', citations: [], passages: [], source: 'rules',
        reply: 'Hola. Soy el Aprendiz IA de Ciencia del Energismo. Pregúntame sobre las enseñanzas —por ejemplo «¿Qué es el pranayama?» o «¿Qué dicen los libros sobre la respiración consciente?»— y te respondo solo desde los 66 libros de la Biblioteca oficial, con la cita exacta. Si algo no está en los libros, te lo digo claro.' };
    }
    // Límite amplio: el pasaje con todos los términos puede no ser el
    // de mayor TF-IDF; filtrar sobre solo 5 lo dejaba fuera.
    var interpretation = interpretQuestion(question);
    var results = CORPUS.search(index, interpretation.searchTerms.join(' '),
      Object.assign({}, options, { limit: options.limit || 25 }));
    // Evidencia suficiente: al menos un pasaje que cubra parte real de la
    // pregunta; si no, rechazo sin rellenar con conocimiento general.
    var terms = interpretation.terms;
    // Evidencia real: con 2+ términos deben coincidir al menos 2. Así
    // «capital de Francia» (solo coincide «capital» en el corpus) se
    // rechaza limpio sin llamar a Gemini, y «respiración consciente» pasa.
    var strong = results.filter(function (r) {
      return r.coverage >= 0.34 && (terms.length < 2 || r.matched >= 2);
    }).sort(function (a, b) {
      return (b.matched - a.matched) || (b.score - a.score);
    });
    if (!strong.length) {
      return {
        found: false,
        reply: CORPUS.REJECTION + ' No encontré la respuesta en la Biblioteca oficial. ' +
          'Puedes consultar las fuentes oficiales gratuitas: Biblioteca ' + SOURCES.biblioteca +
          ' y Videoteca ' + SOURCES.videoteca + '.',
        citations: [], passages: [], source: 'rules', interpretation: interpretation
      };
    }
    var top = strong.slice(0, options.maxPassages || 6);
    // Respaldo por reglas: solo 2 extractos en el texto (no muro); los
    // 4 pasajes viajan igual para Gemini y para «Citas y pasajes».
    var lines = top.slice(0, 2).map(function (r) {
      return '«' + excerptAround(r.passage.text, terms, 220) + '»\n— ' + CORPUS.citation(r.passage);
    });
    return {
      found: true,
      reply: 'Según los libros:\n\n' + lines.join('\n\n') +
        '\n\nSeguir aprendiendo / Ver fuente: ' + SOURCES.biblioteca,
      citations: top.map(function (r) { return CORPUS.citation(r.passage); }),
      passages: top.map(function (r) {
        return { docId: r.passage.docId, title: r.passage.title, section: r.passage.section, page: r.passage.page, text: r.passage.text, score: r.score };
      }),
      source: 'rules', interpretation: interpretation
    };
  }

  // Prompt para Gemini: redacta SOLO desde los pasajes, con citas; si los
  // pasajes no responden, debe decir que no está en los libros.
  function geminiPrompt(passages, question, interpretation) {
    var evidence = passages.map(function (p, i) {
      return '[' + (i + 1) + '] ' + CORPUS.citation(p) + '\n' + excerpt(p.text, 1100);
    }).join('\n\n');
    var interp = interpretation || (question ? interpretQuestion(question) : null);
    var lines = [
      'Eres el Aprendiz IA de Ciencia del Energismo. Informas, nunca convences ni ruegas.',
      'Responde ÚNICAMENTE desde los pasajes de la Biblioteca oficial que siguen. Nada de conocimiento general ni información externa.',
      'INTERPRETACIÓN PREVIA (hazla antes de responder): identifica qué pregunta realmente el usuario, su intención y cualquier término ambiguo, y que esa interpretación guíe qué pasajes usas y cómo ordenas la respuesta. Descarta los pasajes que solo coinciden en palabras pero no responden; nunca pegues un pasaje sin relación con la pregunta.'
    ];
    if (interp) lines.push('Interpretación detectada: intención «' + interp.intent + '», términos clave: ' +
      (interp.terms.join(', ') || '(ninguno)') + (interp.ambiguous ?
      '. La pregunta es AMBIGUA (' + interp.ambiguousTerms.join(', ') + '): empieza diciendo en una frase breve cómo la interpretaste.' :
      '. No es ambigua: no hace falta declarar la interpretación, úsala para estructurar.'));
    lines = lines.concat([
      'Si ningún pasaje responde la pregunta, di exactamente: «Información no encontrada en la Biblioteca oficial.» y nada más.',
      'Respuesta COMPLETA, razonada y desarrollada en español claro, entre 300 y 450 palabras. Mínimo 260 palabras si los pasajes dan material; una respuesta corta y básica es un fallo. Solo más corta si los pasajes de verdad dan para menos; nunca rellenes con conocimiento externo.',
      'Estructura obligatoria, con estos encabezados en línea propia:',
      'Respuesta directa: la respuesta a la pregunta en dos o tres frases, sin rodeos.',
      'Desarrollo: tres párrafos que razonen desde los pasajes: explica el porqué y el cómo, conecta las ideas de los distintos pasajes entre sí, distingue casos, matices o advertencias, y si se contradicen en apariencia, dilo citando ambas partes. Si la pregunta pide una lista (alimentos, pasos, clases…), enumera con viñetas «- » TODOS los elementos que aparezcan en los pasajes, sin añadir ninguno de fuera, y explica cada grupo.',
      'En la práctica: qué implica lo anterior para el aprendiz según los libros (solo si los pasajes lo sostienen; si no, omite esta sección).',
      'Cierre: una o dos frases que resuman la idea central.',
      'Cada afirmación lleva su cita en línea, tal como viene en el pasaje: (Libro → sección → p. N). No inventes libros, secciones ni páginas, y no cites un pasaje para algo que no dice.',
      'Mantén la terminología de la fuente; no presentes inferencias propias como afirmaciones de la Ciencia del Energismo. Explica con tus palabras: no copies los pasajes enteros ni hagas un muro de texto.',
      'NO añadas al final lista de citas ni enlace a la fuente: la interfaz ya muestra las citas y los pasajes en un apartado plegable.',
      '',
      'PASAJES:',
      evidence || '(sin pasajes: debes rechazar)'
    ]);
    return lines.join('\n');
  }

  // v5: segunda pasada cuando la primera respuesta salió corta.
  function expansionPrompt(passages, question, previous, interpretation) {
    return geminiPrompt(passages, question, interpretation) + '\n\n' +
      'TU RESPUESTA ANTERIOR QUEDÓ DEMASIADO CORTA (' + countWords(previous) + ' palabras):\n' +
      String(previous || '') + '\n\n' +
      'Reescríbela COMPLETA entre 300 y 450 palabras, con la misma estructura y citas, ' +
      'desarrollando el razonamiento SOLO desde los pasajes de arriba: más explicación, ' +
      'más conexiones entre pasajes, matices y práctica. No añadas datos que no estén en los pasajes.';
  }

  return { answer: answer, geminiPrompt: geminiPrompt, expansionPrompt: expansionPrompt, interpretQuestion: interpretQuestion, countWords: countWords, needsExpansion: needsExpansion, SOURCES: SOURCES, isGreeting: isGreeting, excerpt: excerpt, excerptAround: excerptAround };
});
