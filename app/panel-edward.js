/* Panel Edward — interfaz sobre Machine. Tareas locales seguras, sin red. */
(function () {
  'use strict';

  var STORAGE_KEY = 'aion-panel-edward-v1';
  var machine = new window.AionMachine.Machine();
  var persist = true;
  var autoTimer = null;

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  // --- Tareas de ejemplo seguras (sin red, sin archivos, sin gastar nada) ---
  machine.register('revisar-estado', function (params, ctx) {
    ctx.log('Revisando módulos locales del proyecto');
    return delay(400).then(function () {
      return {
        modulos: ['ebook', 'guion', 'app', 'promocion', 'panel-edward'],
        estado: 'presentes en el repositorio',
        integracionesEnVivo: 'ninguna desde este panel'
      };
    });
  });

  machine.register('contar-capitulos', function (params, ctx) {
    var total = params.total || 27;
    ctx.log('Contando capítulos del guion: ' + total);
    return delay(400).then(function () {
      return { capitulos: total, duracionPorCapituloMin: 15, totalMin: total * 15 };
    });
  });

  machine.register('generar-resumen', function (params, ctx) {
    ctx.log('Resumiendo el historial de ejecuciones');
    return delay(250).then(function () { return machine.stats(); });
  });

  machine.register('simular-error', function () {
    return delay(300).then(function () {
      throw new Error('Error simulado desde el Panel Edward (sin efectos reales)');
    });
  });

  // --- Persistencia local ---
  function save() {
    if (!persist) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(machine.snapshot()));
    } catch (e) { /* almacenamiento no disponible: el panel sigue funcionando */ }
  }

  function restore() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) machine.restore(JSON.parse(raw));
    } catch (e) { /* historial ilegible: se empieza de cero */ }
  }

  // --- Render ---
  function el(id) { return document.getElementById(id); }

  function badge(status) {
    var cls = status === 'success' ? 'ok' : status === 'error' ? 'err' : 'run';
    return '<span class="badge ' + cls + '">' + status + '</span>';
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function render() {
    var stats = machine.stats();
    el('machine-state').textContent = machine.state;
    el('stat-active').textContent = stats.running;
    el('stat-queued').textContent = stats.queued;
    el('stat-success').textContent = stats.success;
    el('stat-error').textContent = stats.error;
    el('health-machine').textContent = machine.state === 'running' ? 'ejecutando' : 'ok';

    var history = el('history');
    if (!machine.executions.length) {
      history.innerHTML = '<p class="note">Todavía no hay ejecuciones. Prueba una acción de arriba.</p>';
    } else {
      history.innerHTML = machine.executions.map(function (e) {
        var duration = e.durationMs === null ? '—' : e.durationMs + ' ms';
        return '<details class="execution"><summary>' + badge(e.status) + ' <strong>' +
          escapeHtml(e.action) + '</strong> · ' + escapeHtml(e.createdAt) +
          ' · ' + duration + ' · origen: ' + escapeHtml(e.origin) + '</summary>' +
          '<pre>' + escapeHtml(JSON.stringify(e, null, 2)) + '</pre></details>';
      }).join('');
    }

    var logs = el('logs');
    logs.innerHTML = machine.logs.length
      ? machine.logs.map(function (l) {
          return '<li class="' + escapeHtml(l.level) + '">' + escapeHtml(l.at) +
            ' — ' + escapeHtml(l.message) + '</li>';
        }).join('')
      : '<li class="note">Sin eventos todavía.</li>';
  }

  machine.on(function () { render(); save(); });

  // --- Acciones y configuración ---
  document.querySelectorAll('[data-action]').forEach(function (button) {
    button.addEventListener('click', function () {
      var action = button.getAttribute('data-action');
      var params = action === 'contar-capitulos' ? { total: 27 } : {};
      machine.enqueue(action, params, 'panel');
    });
  });

  el('config-persist').addEventListener('change', function (event) {
    persist = event.target.checked;
    el('storage-state').textContent = persist ? 'activo' : 'apagado';
    if (persist) { save(); } else {
      try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* sin almacenamiento */ }
    }
  });

  el('config-auto').addEventListener('change', function (event) {
    if (event.target.checked) {
      autoTimer = setInterval(function () {
        machine.enqueue('revisar-estado', {}, 'automatizacion');
      }, 60000);
      el('auto-state').textContent = 'Automatización encendida: revisa el estado cada 60 segundos.';
    } else {
      clearInterval(autoTimer);
      autoTimer = null;
      el('auto-state').textContent = 'Automatización apagada.';
    }
  });

  el('clear-history').addEventListener('click', function () {
    machine.clearHistory();
    render(); save();
  });

  el('export-history').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(machine.snapshot(), null, 2)],
      { type: 'application/json' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'aion-panel-edward-historial.json';
    link.click();
    URL.revokeObjectURL(link.href);
  });

  restore();
  render();
  machine.log('info', 'Panel Edward cargado; Machine en estado ' + machine.state);
})();
