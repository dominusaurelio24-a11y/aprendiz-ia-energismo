// Chat del Aprendiz: despierta el backend al cargar, muestra estado de
// carga, reintenta una vez y nunca inventa si el servicio no responde.
(function () {
  'use strict';
  var BACKEND = (window.BACKEND_URL || 'https://aprendiz-ia-energismo-backend.onrender.com').replace(/\/$/, '');
  function $(id) { return document.getElementById(id); }
  function addMsg(text, who) {
    var div = document.createElement('div');
    div.className = 'msg ' + who;
    div.textContent = text;
    $('chat-log').appendChild(div);
    $('chat-log').scrollTop = $('chat-log').scrollHeight;
    return div;
  }
  function fetchTimeout(url, opts, ms) {
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms) : null;
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (r) { if (timer) clearTimeout(timer); return r; },
      function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  fetchTimeout(BACKEND + '/health', {}, 60000).catch(function () {});
  var busy = false;
  function askOnce(question) {
    return fetchTimeout(BACKEND + '/api/ask', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: question })
    }, 60000).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }
  function ask(question) {
    var input = $('chat-input');
    question = (question || input.value).trim();
    if (!question || busy) return;
    busy = true; $('chat-send').disabled = true;
    input.value = '';
    addMsg(question, 'user');
    // Saludos: respuesta local instantánea, sin despertar el servidor.
    if (window.APRENDIZ && window.APRENDIZ.isGreeting(question)) {
      addMsg(window.APRENDIZ.answer({ passages: [] }, question).reply, 'agent');
      busy = false; $('chat-send').disabled = false; input.focus();
      return;
    }
    var wait = addMsg('Despertando el servidor y consultando los libros…', 'agent waiting');
    var slow = setTimeout(function () {
      wait.textContent = 'El servidor estaba dormido; sigue despertando, un momento…';
    }, 6000);
    askOnce(question)
      .catch(function () {
        wait.textContent = 'Reintentando la consulta…';
        return new Promise(function (res) { setTimeout(res, 3000); })
          .then(function () { return askOnce(question); });
      })
      .then(function (data) {
        clearTimeout(slow);
        wait.className = 'msg agent';
        wait.textContent = data.reply || window.CORPUS.REJECTION;
      })
      .catch(function () {
        clearTimeout(slow);
        wait.className = 'msg agent';
        wait.textContent = 'El servicio de consulta no respondió tras reintentarlo. ' +
          'Puedes consultar la Biblioteca oficial: https://www.cienciadelenergismo.org/biblioteca';
      })
      .then(function () {
        busy = false; $('chat-send').disabled = false; input.focus();
        $('chat-log').scrollTop = $('chat-log').scrollHeight;
      });
  }
  $('chat-send').addEventListener('click', function () { ask(); });
  $('chat-input').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ask(); });
  Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (chip) {
    chip.addEventListener('click', function () { ask(chip.textContent.trim()); });
  });
  $('corpus-note').textContent = 'Cada respuesta cita libro y página. Sin respaldo en los libros: «Información no encontrada».';
  addMsg('Hola. Pregúntame sobre las enseñanzas y te respondo solo desde los 66 libros de la Biblioteca oficial, con la cita exacta.', 'agent');
})();
