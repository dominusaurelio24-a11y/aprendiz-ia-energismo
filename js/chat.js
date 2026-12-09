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
  // Síntesis primero; las citas y pasajes van plegados abajo (<details>),
  // no como muro de texto. Todo con textContent: sin HTML inyectado.
  function renderAnswer(div, data) {
    div.textContent = '';
    var reply = String(data.reply || window.CORPUS.REJECTION)
      .replace(/\n+Seguir aprendiendo[\s\S]*$/, '')
      .replace(/\n+Citas:[\s\S]*$/, '').trim();
    if (data.found && data.source !== 'gemini' && data.passages && data.passages.length) {
      reply = 'Esto es lo que dicen los libros sobre tu pregunta. ' +
        'Abre «Citas y pasajes» para ver el texto exacto con su cita.';
    }
    if (data.interpretation && data.interpretation.ambiguous && data.found) {
      var ip = document.createElement('p'); ip.className = 'interp';
      ip.textContent = data.interpretation.summary; div.appendChild(ip);
    }
    reply.split(/\n{2,}/).forEach(function (block) {
      var headMatch = block.match(/^(Respuesta directa|Desarrollo|En la práctica|Cierre):\s*/);
      if (headMatch) {
        var h = document.createElement('h3'); h.textContent = headMatch[1];
        div.appendChild(h); block = block.slice(headMatch[0].length);
        if (!block.trim()) return;
      }
      var lines = block.split('\n').filter(function (l) { return l.trim(); });
      var bullets = lines.filter(function (l) { return /^\s*[-•]/.test(l); });
      if (bullets.length && bullets.length >= lines.length - 1) {
        if (lines.length > bullets.length) {
          var p0 = document.createElement('p');
          p0.textContent = lines[0].replace(/\*\*/g, '');
          div.appendChild(p0);
        }
        var ul = document.createElement('ul');
        bullets.forEach(function (l) {
          var li = document.createElement('li');
          li.textContent = l.replace(/^\s*[-•]\s*/, '').replace(/\*\*/g, '');
          ul.appendChild(li);
        });
        div.appendChild(ul);
      } else {
        var p = document.createElement('p');
        p.textContent = block.replace(/\*\*/g, '');
        div.appendChild(p);
      }
    });
    var passages = data.passages || [];
    if (data.found && passages.length) {
      var details = document.createElement('details');
      details.className = 'cites';
      var summary = document.createElement('summary');
      summary.textContent = 'Citas y pasajes (' + passages.length + ')';
      details.appendChild(summary);
      passages.forEach(function (psg, i) {
        var item = document.createElement('div');
        item.className = 'cite';
        var cite = (data.citations && data.citations[i]) ||
          (psg.title + (psg.page ? ' → p. ' + psg.page : ''));
        var head = document.createElement('strong');
        head.textContent = cite;
        var body = document.createElement('p');
        var text = String(psg.text || '').replace(/\s+/g, ' ').trim();
        body.textContent = '«' + (text.length > 600 ? text.slice(0, 600) + '…' : text) + '»';
        item.appendChild(head); item.appendChild(body);
        details.appendChild(item);
      });
      div.appendChild(details);
    }
    $('chat-log').scrollTop = $('chat-log').scrollHeight;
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
  var lastQuestion = '';
  function isTouch() { return window.matchMedia && window.matchMedia('(pointer: coarse)').matches; }
  function setThinking(on) {
    var fig = $('apprentice'); if (fig) fig.className = 'apprentice' + (on ? ' thinking' : '');
  }
  function askOnce(question, mode) {
    return fetchTimeout(BACKEND + '/api/ask', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: question, mode: mode || null })
    }, 60000).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }
  function ask(question, mode, display) {
    var input = $('chat-input');
    question = (question || input.value).trim();
    if (!question || busy) return;
    busy = true; $('chat-send').disabled = true;
    input.value = '';
    // v5 móvil: al enviar, el teclado se retira mientras responde.
    input.blur();
    var empty = $('empty-state'); if (empty) empty.hidden = true;
    lastQuestion = question; setThinking(true);
    addMsg(display || question, 'user');
    // Saludos: respuesta local instantánea, sin despertar el servidor.
    if (window.APRENDIZ && window.APRENDIZ.isGreeting(question)) {
      addMsg(window.APRENDIZ.answer({ passages: [] }, question).reply, 'agent');
      busy = false; $('chat-send').disabled = false; setThinking(false);
      if (!isTouch()) input.focus();
      return;
    }
    var wait = addMsg('Despertando el servidor y consultando los libros…', 'agent waiting loading');
    var phases = ['Interpretando tu pregunta…', 'Buscando en los 66 libros…',
      'Razonando desde los pasajes con sus citas…',
      'El servidor estaba dormido; sigue despertando, un momento…'];
    var phase = 0;
    var slow = setInterval(function () {
      phase = Math.min(phase + 1, phases.length - 1);
      wait.textContent = phases[phase];
    }, 3500);
    askOnce(question, mode)
      .catch(function () {
        wait.className = 'msg agent waiting loading'; wait.textContent = 'Reintentando la consulta…';
        return new Promise(function (res) { setTimeout(res, 3000); })
          .then(function () { return askOnce(question, mode); });
      })
      .then(function (data) {
        clearInterval(slow);
        wait.className = 'msg agent';
        renderAnswer(wait, data);
      })
      .catch(function () {
        clearInterval(slow);
        wait.className = 'msg agent';
        wait.textContent = 'El servicio de consulta no respondió tras reintentarlo. ' +
          'Puedes consultar la Biblioteca oficial: https://www.cienciadelenergismo.org/biblioteca';
      })
      .then(function () {
        busy = false; $('chat-send').disabled = false; setThinking(false);
        var fu = $('followups'); if (fu) fu.hidden = false;
        if (!isTouch()) input.focus();
        $('chat-log').scrollTop = $('chat-log').scrollHeight;
      });
  }
  $('chat-send').addEventListener('click', function () { ask(); });
  $('chat-input').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ask(); });
  Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (chip) {
    chip.addEventListener('click', function () { ask(chip.textContent.trim()); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.chip.follow'), function (chip) {
    chip.addEventListener('click', function () {
      if (!lastQuestion) return;
      var mode = chip.getAttribute('data-mode');
      var label = mode === 'profundizar' ? 'Profundizar: '
        : mode === 'ejemplo' ? 'Ejemplo del libro: ' : 'Más sencillo: ';
      ask(lastQuestion, mode, label + lastQuestion);
    });
  });
  $('corpus-note').textContent = 'Cada respuesta cita libro y página. Sin respaldo en los libros: «Información no encontrada».';
  addMsg('Hola. Pregúntame sobre las enseñanzas y te respondo solo desde los 66 libros de la Biblioteca oficial, con la cita exacta.', 'agent');
})();
