// Motor de recuperación anclado: indexa SOLO los textos que se le pasan
// (los 66 libros de «01 Biblioteca oficial» cuando llegue el paquete TXT).
// Sin evidencia suficiente, el agente rechaza: nunca conocimiento general.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CORPUS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STOPWORDS = Object.create(null);
  ('el la los las un una unos unas de del en y o a con por para que es se su al lo como mas pero sus le ya este esta esto entre cuando muy sin sobre tambien me hasta hay donde quien desde todo nos durante uno ni contra otros ese eso ante ellos esto mi antes algunos que unos yo otro otras otra el tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros mi mis tu te ti tu tus ellas nosotras vosotros vosotras os mio mias tuyo tuya ellos ellas suyo suya nuestro nuestra vuestro vuestra esos esas estoy estas esta estamos estas estan dicen dice libro libros ensenanza ensenanzas segun explicame explica quiero saber the of and to in is you that it he was for on are as with his they i at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part')
    .split(' ').forEach(function (w) { STOPWORDS[w] = true; });

  function normalize(text) {
    return String(text || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function stem(word) {
    // Stemming ligero ES: adverbios y reflexivos a su raíz
    // (espiritualmente -> espiritual, conscientemente -> consciente,
    // protegerse -> proteger) y plural -> singular.
    if (word.length >= 9 && /mente$/.test(word)) return word.slice(0, -5);
    if (word.length >= 8 && /rse$/.test(word)) return word.slice(0, -2);
    if (word.length >= 6 && /es$/.test(word)) return word.slice(0, -2);
    if (word.length >= 5 && /s$/.test(word)) return word.slice(0, -1);
    return word;
  }

  function tokenize(text) {
    return normalize(text).split(/[^a-z0-9]+/).filter(function (w) {
      return w.length >= 3 && !STOPWORDS[w];
    }).map(stem);
  }

  // Documento: { id, title, section, page, text } — procedencia obligatoria.
  function validateDocument(doc) {
    var errors = [];
    if (!doc || typeof doc !== 'object') return ['document missing'];
    ['id', 'title', 'section', 'text'].forEach(function (f) {
      if (!doc[f] || typeof doc[f] !== 'string' || !doc[f].trim()) errors.push(f);
    });
    if (doc.page !== null && doc.page !== undefined &&
        (typeof doc.page !== 'number' || doc.page < 1)) errors.push('page');
    return errors;
  }

  function chunkText(text, maxChars) {
    maxChars = maxChars || 900;
    var paragraphs = String(text || '').split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean);
    var chunks = [];
    var current = '';
    paragraphs.forEach(function (p) {
      if (current && (current.length + 2 + p.length) > maxChars) {
        chunks.push(current); current = p;
      } else {
        current = current ? current + '\n\n' + p : p;
      }
      while (current.length > maxChars) {
        chunks.push(current.slice(0, maxChars));
        current = current.slice(maxChars);
      }
    });
    if (current) chunks.push(current);
    return chunks;
  }

  function buildIndex(documents) {
    var passages = [];
    documents.forEach(function (doc) {
      var errors = validateDocument(doc);
      if (errors.length) throw new Error('invalid document ' + (doc && doc.id) + ': ' + errors.join(', '));
      chunkText(doc.text).forEach(function (chunk, i) {
        var tokens = tokenize(chunk);
        var tf = Object.create(null);
        tokens.forEach(function (t) { tf[t] = (tf[t] || 0) + 1; });
        passages.push({
          docId: doc.id, title: doc.title, section: doc.section,
          page: doc.page === undefined ? null : doc.page,
          chunkIndex: i, text: chunk, tf: tf, length: tokens.length
        });
      });
    });
    var df = Object.create(null);
    var postings = Object.create(null);
    passages.forEach(function (p, i) {
      Object.keys(p.tf).forEach(function (t) {
        df[t] = (df[t] || 0) + 1;
        (postings[t] = postings[t] || []).push(i);
      });
    });
    return { passages: passages, df: df, postings: postings, totalDocs: documents.length };
  }

  function search(index, query, options) {
    options = options || {};
    var limit = options.limit || 5;
    var minScore = options.minScore === undefined ? 0.5 : options.minScore;
    var terms = Array.from(new Set(tokenize(query)));
    if (!terms.length || !index.passages.length) return [];
    var n = index.passages.length;
    // Solo candidatos del índice invertido: no escanear los 47k pasajes.
    var candidateIdx = null;
    if (index.postings) {
      var seen = {};
      candidateIdx = [];
      terms.forEach(function (t) {
        (index.postings[t] || []).forEach(function (i) {
          if (!seen[i]) { seen[i] = true; candidateIdx.push(i); }
        });
      });
    }
    var candidates = candidateIdx
      ? candidateIdx.map(function (i) { return index.passages[i]; })
      : index.passages;
    var scored = candidates.map(function (p) {
      var score = 0; var matched = 0;
      terms.forEach(function (t) {
        if (p.tf[t]) {
          matched += 1;
          var idf = Math.log(1 + n / (index.df[t] || n));
          score += (1 + Math.log(p.tf[t])) * idf;
        }
      });
      return { passage: p, score: score, matched: matched, coverage: matched / terms.length };
    }).filter(function (r) { return r.matched > 0 && r.score >= minScore; });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, limit);
  }

  function citation(passage) {
    var parts = [passage.title];
    // Sin sección real en el texto no se inventa ni se muestra ruido.
    if (passage.section && passage.section !== 'Sin sección declarada') parts.push(passage.section);
    if (passage.page) parts.push('p. ' + passage.page);
    return parts.join(' → ');
  }

  var REJECTION = 'Información no encontrada en la Biblioteca oficial.';

  return {
    normalize: normalize, tokenize: tokenize, validateDocument: validateDocument,
    chunkText: chunkText, buildIndex: buildIndex, search: search,
    citation: citation, REJECTION: REJECTION
  };
});
