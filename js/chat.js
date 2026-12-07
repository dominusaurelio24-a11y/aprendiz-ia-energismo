// Chat del Aprendiz: pregunta al backend (recuperación + Gemini). Sin
// backend/corpus en el navegador, rechaza limpiamente: nunca inventa.
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function addMsg(text, who) {
    var div = document.createElement('div');
    div.className = 'msg ' + who;
    div.textContent = text;
    $('chat-log').appendChild(div);
    $('chat-log').scrollTop = $('chat-log').scrollHeight;
  }
  function ask() {
    var input = $('chat-input');
    var question = input.value.trim();
    if (!question) return;
    input.value = '';
    addMsg(question, 'user');
    var backend = window.BACKEND_URL || '';
    fetch(backend.replace(/\/$/, '') + '/api/ask', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: question })
    }).then(function (r) { return r.json(); })
      .then(function (data) { addMsg(data.reply || window.CORPUS.REJECTION, 'agent'); })
      .catch(function () {
        addMsg(window.CORPUS.REJECTION + ' El servicio de consulta no está disponible ahora; ' +
          'consulta la Biblioteca oficial: https://www.cienciadelenergismo.org/biblioteca', 'agent');
      });
  }
  $('chat-send').addEventListener('click', ask);
  $('chat-input').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ask(); });
  $('corpus-note').textContent = 'Cada respuesta cita libro, conferencia/sección y página. Sin respaldo en los libros: «Información no encontrada».';
  addMsg('Hola. Pregúntame sobre las enseñanzas y te respondo solo desde los 66 libros de la Biblioteca oficial, con la cita exacta.', 'agent');
})();
