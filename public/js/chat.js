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
    reply.split(/\n{2,}/).forEach(function (block) {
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
    var wait = addMsg('Despertando el servidor y consultando los libros…', 'agent waiting loading');
    var slow = setTimeout(function () {
      wait.textContent = 'El servidor estaba dormido; sigue despertando, un momento…';
    }, 6000);
    askOnce(question)
      .catch(function () {
        wait.className = 'msg agent waiting loading'; wait.textContent = 'Reintentando la consulta…';
        return new Promise(function (res) { setTimeout(res, 3000); })
          .then(function () { return askOnce(question); });
      })
      .then(function (data) {
        clearTimeout(slow);
        wait.className = 'msg agent';
        renderAnswer(wait, data);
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
