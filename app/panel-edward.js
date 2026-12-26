/* Panel Edward — interfaz sobre Machine. Tareas locales seguras, sin red. */
(function () {
  'use strict';

  var STORAGE_KEY = 'aion-panel-edward-v1';
  var machine = new window.AionMachine.Machine();
  var persist = true;
  var automations = null;
  var editingAutomationId = null;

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
  }, { objective: 'Revisar el estado local del proyecto' });

  machine.register('contar-capitulos', function (params, ctx) {
    var total = params.total || 27;
    ctx.log('Contando capítulos del guion: ' + total);
    return delay(400).then(function () {
      return { capitulos: total, duracionPorCapituloMin: 15, totalMin: total * 15 };
    });
  }, { objective: 'Contar los capítulos del guion' });

  machine.register('generar-resumen', function (params, ctx) {
    ctx.log('Resumiendo el historial de ejecuciones');
    return delay(250).then(function () { return machine.stats(); });
  }, { objective: 'Resumir el historial de ejecuciones' });

  machine.register('simular-error', function () {
    return delay(300).then(function () {
      throw new Error('Error simulado desde el Panel Edward (sin efectos reales)');
    });
  }, { objective: 'Simular un error sin efectos reales' });

  // Acción sensible de ejemplo: publicar sería salir al mundo, así que
  // el protocolo exige aprobación humana. Sigue siendo una simulación
  // local: no publica nada ni usa la red.
  machine.register('publicar-lanzamiento', function (params, ctx) {
    ctx.log('Publicación simulada aprobada por una persona (sin red)');
    return delay(300).then(function () {
      return { publicado: false, nota: 'Simulación local: nada se publicó' };
    });
  }, { sensitive: true, objective: 'Publicar el lanzamiento de Aion (simulado)' });

  // Video automatizado: acciones locales de Machine, invocables desde
  // Premisa 9 (EJECUTAR / AUTOMATIZAR) y desde automatizaciones.
  // Generan y descargan localmente; nunca publican.
  function accionVideo(formato) {
    return function (params, ctx) {
      ctx.log('Generando video ' + formato + ' de Aion con banda sonora');
      return window.AionVideo.generar(formato).then(function (r) {
        var link = document.createElement('a');
        link.href = URL.createObjectURL(r.blob);
        link.download = 'aion-video-' + formato + '.' + r.extension;
        link.click();
        URL.revokeObjectURL(link.href);
        return { formato: formato, extension: r.extension,
          segundos: r.plan.segundosTotales, publicado: false };
      });
    };
  }
  machine.register('generar-video-largo', accionVideo('largo'),
    { objective: 'Generar el video largo de Aion (local)' });
  machine.register('generar-video-corto', accionVideo('corto'),
    { objective: 'Generar el video corto de Aion (local)' });

  // --- Automatizaciones programables sobre Machine ---
  automations = new window.AionMachine.Automations(machine, {
    onChange: function () { render(); save(); }
  });

  // --- Lenguaje Premisa 9 sobre Machine ---
  var premisa9 = new window.AionPremisa9.Premisa9(machine, automations);
  var blockMode = false;

  // --- Persistencia local ---
  function save() {
    if (!persist) return;
    try {
      var snapshot = machine.snapshot();
      snapshot.automations = automations ? automations.snapshot() : [];
      snapshot.premisa9 = premisa9.snapshot();
      snapshot.blockMode = blockMode;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch (e) { /* almacenamiento no disponible: el panel sigue funcionando */ }
  }

  function restore() {
    var snapshot = null;
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) snapshot = JSON.parse(raw);
    } catch (e) { /* historial ilegible: se empieza de cero */ }
    if (snapshot) machine.restore(snapshot);
    if (snapshot && Array.isArray(snapshot.automations)) {
      automations.restore(snapshot.automations);
    } else {
      // Primera vez (o datos de la versión anterior): la automatización de
      // ejemplo queda integrada en el sistema nuevo, pausada como antes.
      automations.create({
        name: 'Ejemplo: revisar el estado',
        action: 'revisar-estado',
        intervalMinutes: 1,
        enabled: false
      });
    }
    if (snapshot && snapshot.premisa9) premisa9.restore(snapshot.premisa9);
    if (snapshot && snapshot.blockMode) blockMode = true;
    // Si la parada total quedó activa, las automatizaciones no se
    // reprograman al abrir: esperan a que una persona reanude.
    if (machine.paused) automations.pauseAll();
  }

  // --- Render ---
  function el(id) { return document.getElementById(id); }

  function badge(status) {
    var cls = status === 'success' ? 'ok'
      : status === 'awaiting-approval' ? 'warn'
      : ['error', 'blocked', 'rejected', 'cancelled'].indexOf(status) !== -1 ? 'err'
      : 'run';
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
    el('health-machine').textContent = machine.paused ? 'parada total'
      : machine.state === 'running' ? 'ejecutando' : 'ok';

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

    renderAutomations();
    renderLimits();
    renderBlock();
    renderPremisa9();
    renderCapas();

    var logs = el('logs');
    logs.innerHTML = machine.logs.length
      ? machine.logs.map(function (l) {
          return '<li class="' + escapeHtml(l.level) + '">' + escapeHtml(l.at) +
            ' — ' + escapeHtml(l.message) + '</li>';
        }).join('')
      : '<li class="note">Sin eventos todavía.</li>';
  }

  function formatWhen(iso) {
    if (!iso) return '—';
    var date = new Date(iso);
    return isNaN(date.getTime()) ? iso : date.toLocaleString('es-MX');
  }

  function renderAutomations() {
    var container = el('automations');
    if (!container || !automations) return;
    var items = automations.list();
    if (!items.length) {
      container.innerHTML = '<p class="note">Todavía no hay automatizaciones. ' +
        'Crea la primera con el formulario de arriba.</p>';
      return;
    }
    container.innerHTML = items.map(function (item) {
      var last = 'sin ejecuciones todavía';
      if (item.lastRunAt) {
        last = formatWhen(item.lastRunAt) + ' · ' + escapeHtml(item.lastStatus || '—');
        if (item.lastStatus === 'error' && item.lastError) {
          last += ' · ' + escapeHtml(item.lastError);
        } else if (item.lastStatus === 'success') {
          var result = JSON.stringify(item.lastResult);
          if (result && result.length > 120) result = result.slice(0, 117) + '…';
          last += ' · ' + escapeHtml(result || 'sin resultado');
        }
      }
      var stateBadge = item.enabled
        ? '<span class="badge ok">activa</span>'
        : '<span class="badge warn">pausada</span>';
      var toggle = item.enabled
        ? '<button type="button" class="small secondary" data-auto-pause="' +
          escapeHtml(item.id) + '">Pausar</button>'
        : '<button type="button" class="small" data-auto-resume="' +
          escapeHtml(item.id) + '">Reactivar</button>';
      return '<article class="automation"><h3>' + escapeHtml(item.name) + ' ' +
        stateBadge + '</h3>' +
        '<p>Acción: <strong>' + escapeHtml(item.action) + '</strong> · cada ' +
        item.intervalMinutes + ' min</p>' +
        '<p>Próxima ejecución: ' + formatWhen(item.nextRunAt) + '</p>' +
        '<p>Última ejecución: ' + last + '</p>' +
        '<div class="actions">' + toggle +
        '<button type="button" class="small secondary" data-auto-edit="' +
        escapeHtml(item.id) + '">Editar</button>' +
        '<button type="button" class="small danger" data-auto-delete="' +
        escapeHtml(item.id) + '">Eliminar</button></div></article>';
    }).join('');
  }

  function renderLimits() {
    var limits = machine.limits();
    el('limits-state').textContent = limits.paused
      ? 'PARADA TOTAL activa' : 'operando';
    el('limits-pending').textContent = limits.pendingApprovals;
    el('emergency-stop').hidden = limits.paused;
    el('resume-all').hidden = !limits.paused;
    el('limits-objectives').innerHTML = limits.objectives.map(function (o) {
      var tags = (o.allowed
        ? '<span class="badge ok">permitido</span>'
        : '<span class="badge err">bloqueado</span>') +
        (o.sensitive ? ' <span class="badge warn">sensible: requiere aprobación</span>' : '');
      return '<li><strong>' + escapeHtml(o.action) + '</strong> ' + tags +
        (o.objective ? '<br><span class="note">' + escapeHtml(o.objective) +
          '</span>' : '') + '</li>';
    }).join('');

    var pending = machine.executions.filter(function (e) {
      return e.status === 'awaiting-approval';
    });
    el('approvals').innerHTML = pending.length
      ? pending.map(function (e) {
          return '<article class="automation"><h3>' + escapeHtml(e.action) +
            ' <span class="badge warn">esperando aprobación</span></h3>' +
            '<p>Origen: ' + escapeHtml(e.origin) + ' · solicitada: ' +
            escapeHtml(formatWhen(e.createdAt)) + '</p>' +
            '<div class="actions">' +
            '<button type="button" class="small" data-approve="' +
            escapeHtml(e.id) + '">Aprobar</button>' +
            '<button type="button" class="small danger" data-reject="' +
            escapeHtml(e.id) + '">Rechazar</button></div></article>';
        }).join('')
      : '<p class="note">Ninguna acción sensible espera aprobación.</p>';

    var modeLabel = { auto: 'auto: decide sola', ask: 'pedir aprobación', block: 'bloquear' };
    el('permission-rules').innerHTML = limits.permissionRules.length
      ? limits.permissionRules.map(function (r) {
          return '<article class="automation"><h3>' + escapeHtml(r.action) +
            ' <span class="badge ' + (r.mode === 'block' ? 'err' :
              r.mode === 'ask' ? 'warn' : 'ok') + '">' +
            escapeHtml(modeLabel[r.mode] || r.mode) + '</span>' +
            (r.expired ? ' <span class="badge err">vencida</span>' : '') +
            '</h3><p>' + (r.expiresAt
              ? 'Vence: ' + escapeHtml(formatWhen(r.expiresAt))
              : 'Sin vencimiento') +
            (r.confirmSensitive ? ' · auto-aprobación sensible confirmada por humano' : '') +
            '</p><div class="actions">' +
            '<button type="button" class="small danger" data-rule-delete="' +
            escapeHtml(r.id) + '">Eliminar regla</button></div></article>';
        }).join('')
      : '<p class="note">Todavía no hay reglas de permisos: ' +
        'lo seguro corre y lo sensible pide aprobación, como hasta ahora.</p>';

    el('audit').innerHTML = machine.audit.length
      ? machine.audit.map(function (a) {
          return '<li>' + escapeHtml(a.at) + ' — [' + escapeHtml(a.type) +
            '] ' + escapeHtml(a.detail) + '</li>';
        }).join('')
      : '<li class="note">Sin registros todavía.</li>';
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

  el('emergency-stop').addEventListener('click', function () {
    if (!window.confirm('¿Activar la parada total? Se cancela la cola y ' +
        'se desprograman las automatizaciones hasta que reanudes.')) return;
    machine.emergencyStop('activada desde el Panel Edward');
    automations.pauseAll();
    render(); save();
  });

  el('resume-all').addEventListener('click', function () {
    machine.resumeAll();
    automations.resumeAll();
    render(); save();
  });

  el('approvals').addEventListener('click', function (event) {
    var target = event.target;
    if (!target.getAttribute) return;
    var approveId = target.getAttribute('data-approve');
    var rejectId = target.getAttribute('data-reject');
    try {
      if (approveId) machine.approve(approveId);
      else if (rejectId) machine.reject(rejectId);
    } catch (error) {
      machine.log('error', error.message);
    }
    render(); save();
  });

  // --- Automatización de permisos ---
  el('rule-action').innerHTML = '<option value="*">Todas las acciones (*)</option>' +
    machine.availableActions().map(function (name) {
      return '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) +
        (machine.isSensitive(name) ? ' (sensible)' : '') + '</option>';
    }).join('');

  el('rule-form').addEventListener('submit', function (event) {
    event.preventDefault();
    el('rule-error').textContent = '';
    var ttl = el('rule-ttl').value;
    try {
      machine.setPermissionRule({
        action: el('rule-action').value,
        mode: el('rule-mode').value,
        ttlMinutes: ttl ? Number(ttl) : null,
        confirmSensitive: el('rule-confirm-sensitive').checked
      });
      el('rule-confirm-sensitive').checked = false;
    } catch (error) {
      el('rule-error').textContent = error.message;
      machine.log('error', error.message);
    }
    render(); save();
  });

  el('permission-rules').addEventListener('click', function (event) {
    var target = event.target;
    if (!target.getAttribute) return;
    var ruleId = target.getAttribute('data-rule-delete');
    if (ruleId) machine.removePermissionRule(ruleId);
    render(); save();
  });

  el('config-persist').addEventListener('change', function (event) {
    persist = event.target.checked;
    el('storage-state').textContent = persist ? 'activo' : 'apagado';
    if (persist) { save(); } else {
      try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* sin almacenamiento */ }
    }
  });

  function resetAutomationForm() {
    editingAutomationId = null;
    el('auto-name').value = '';
    el('auto-action').value = 'revisar-estado';
    el('auto-interval').value = '60';
    el('auto-enabled').checked = true;
    el('auto-submit').textContent = 'Crear automatización';
    el('auto-cancel').hidden = true;
    el('auto-error').textContent = '';
  }

  el('auto-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var action = el('auto-action').value;
    var data = {
      name: el('auto-name').value,
      action: action,
      params: action === 'contar-capitulos' ? { total: 27 } : {},
      intervalMinutes: Number(el('auto-interval').value),
      enabled: el('auto-enabled').checked
    };
    try {
      if (editingAutomationId) {
        automations.update(editingAutomationId, data);
      } else {
        automations.create(data);
      }
      resetAutomationForm();
    } catch (error) {
      el('auto-error').textContent = error.message;
    }
    render(); save();
  });

  el('auto-cancel').addEventListener('click', resetAutomationForm);

  el('automations').addEventListener('click', function (event) {
    var target = event.target;
    if (!target.getAttribute) return;
    var pauseId = target.getAttribute('data-auto-pause');
    var resumeId = target.getAttribute('data-auto-resume');
    var editId = target.getAttribute('data-auto-edit');
    var deleteId = target.getAttribute('data-auto-delete');
    try {
      if (pauseId) automations.pause(pauseId);
      else if (resumeId) automations.resume(resumeId);
      else if (deleteId) {
        var item = automations.list().filter(function (a) {
          return a.id === deleteId;
        })[0];
        if (!item || window.confirm('¿Eliminar la automatización «' +
            item.name + '»?')) {
          automations.remove(deleteId);
          if (editingAutomationId === deleteId) resetAutomationForm();
        }
      } else if (editId) {
        var editing = automations.list().filter(function (a) {
          return a.id === editId;
        })[0];
        if (editing) {
          editingAutomationId = editing.id;
          el('auto-name').value = editing.name;
          el('auto-action').value = editing.action;
          el('auto-interval').value = editing.intervalMinutes;
          el('auto-enabled').checked = editing.enabled;
          el('auto-submit').textContent = 'Guardar cambios';
          el('auto-cancel').hidden = false;
          el('auto-error').textContent = '';
          el('auto-name').focus();
        }
      }
    } catch (error) {
      el('auto-error').textContent = error.message;
    }
    render(); save();
  });

  el('clear-history').addEventListener('click', function () {
    machine.clearHistory();
    render(); save();
  });

  el('export-history').addEventListener('click', function () {
    var snapshot = machine.snapshot();
    snapshot.automations = automations.snapshot();
    var blob = new Blob([JSON.stringify(snapshot, null, 2)],
      { type: 'application/json' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'aion-panel-edward-historial.json';
    link.click();
    URL.revokeObjectURL(link.href);
  });

  // --- Universo de bloque: pasado, presente y futuro coexistiendo ---
  function renderBlock() {
    var map = el('block-map');
    if (!map) return;
    map.hidden = !blockMode;
    el('block-note').hidden = blockMode;
    el('mode-bloque').className = blockMode ? '' : 'secondary';
    el('mode-lineal').className = blockMode ? 'secondary' : '';
    if (!blockMode) return;
    var terminal = ['success', 'error', 'blocked', 'rejected', 'cancelled'];
    var past = machine.executions.filter(function (e) {
      return terminal.indexOf(e.status) !== -1;
    });
    var present = machine.executions.filter(function (e) {
      return terminal.indexOf(e.status) === -1;
    });
    var future = automations.list().filter(function (i) { return i.enabled; });
    function execList(items, empty) {
      return items.length ? '<ul class="plain">' + items.map(function (e) {
        return '<li>' + badge(e.status) + ' <strong>' + escapeHtml(e.action) +
          '</strong><br><span class="note">' +
          escapeHtml(formatWhen(e.finishedAt || e.createdAt)) + ' · ' +
          escapeHtml(e.origin) + '</span></li>';
      }).join('') + '</ul>' : '<p class="note">' + empty + '</p>';
    }
    el('block-past').innerHTML = execList(past,
      'Nada ejecutado todavía: el pasado del bloque está vacío.');
    el('block-present').innerHTML = execList(present,
      'Nada corriendo ni esperando ahora mismo.');
    el('block-future').innerHTML = future.length
      ? '<ul class="plain">' + future.map(function (i) {
          return '<li><strong>' + escapeHtml(i.name) + '</strong><br>' +
            '<span class="note">' + escapeHtml(i.action) + ' cada ' +
            i.intervalMinutes + ' min · próxima: ' +
            escapeHtml(formatWhen(i.nextRunAt)) + '</span></li>';
        }).join('') + '</ul>'
      : '<p class="note">Sin automatizaciones activas: el futuro del ' +
        'bloque aún no tiene fotogramas programados.</p>';
    var frames = past.map(function (e) {
      return { at: e.finishedAt || e.createdAt, label: 'Pasado · ' +
        e.action + ' (' + e.status + ')' };
    }).concat(present.map(function (e) {
      return { at: e.createdAt, label: 'Presente · ' + e.action +
        ' (' + e.status + ')' };
    })).concat(future.map(function (i) {
      return { at: i.nextRunAt, label: 'Futuro · ' + i.name +
        ' (' + i.action + ')' };
    })).filter(function (f) { return f.at; })
      .sort(function (x, y) { return x.at < y.at ? -1 : 1; });
    el('block-timeline').innerHTML = frames.length
      ? frames.map(function (f) {
          return '<li>' + escapeHtml(formatWhen(f.at)) + ' — ' +
            escapeHtml(f.label) + '</li>';
        }).join('')
      : '<li class="note">El bloque está vacío: ejecuta una acción o ' +
        'programa una automatización para poblarlo.</li>';
  }

  el('mode-lineal').addEventListener('click', function () {
    blockMode = false; render(); save();
  });
  el('mode-bloque').addEventListener('click', function () {
    blockMode = true; render(); save();
  });

  // --- Premisa 9: anillo, glosario, editor y propuestas ---
  function renderPremisa9() {
    var ring = el('premisa9-ring');
    if (!ring) return;
    ring.innerHTML = window.AionPremisa9.ringSvg(el('premisa9-program').value);
    el('premisa9-glossary').innerHTML =
      window.AionPremisa9.PREMISAS.map(function (p) {
        return '<li><strong>' + p.glifo + ' ' + p.palabra + '</strong> ' +
          '<span class="note">' + escapeHtml(p.significado) + '</span></li>';
      }).join('');
    var proposals = premisa9.proposals;
    el('premisa9-proposals').innerHTML = proposals.length
      ? proposals.map(function (p) {
          var badgeCls = p.status === 'approved' ? 'ok'
            : p.status === 'rejected' ? 'err' : 'warn';
          var buttons = p.status === 'pending'
            ? '<div class="actions">' +
              '<button type="button" class="small" data-p9-approve="' +
              escapeHtml(p.id) + '">Aprobar</button>' +
              '<button type="button" class="small danger" data-p9-reject="' +
              escapeHtml(p.id) + '">Rechazar</button></div>' : '';
          return '<article class="automation"><h3>' + escapeHtml(p.detail) +
            ' <span class="badge ' + badgeCls + '">' + escapeHtml(p.status) +
            '</span></h3><p class="note">' +
            escapeHtml(formatWhen(p.createdAt)) + ' · ' +
            escapeHtml(p.kind) + '</p>' + buttons + '</article>';
        }).join('')
      : '<p class="note">Sin propuestas todavía.</p>';
  }

  el('premisa9-examples').innerHTML =
    window.AionPremisa9.EJEMPLOS.map(function (ej, i) {
      return '<button type="button" class="small secondary" ' +
        'data-p9-example="' + i + '">' + escapeHtml(ej.titulo) + '</button>';
    }).join(' ');
  el('premisa9-program').value = window.AionPremisa9.EJEMPLOS[0].programa;
  el('premisa9-program').addEventListener('input', renderPremisa9);
  el('premisa9-examples').addEventListener('click', function (event) {
    var idx = event.target.getAttribute &&
      event.target.getAttribute('data-p9-example');
    if (idx === null || idx === undefined) return;
    el('premisa9-program').value =
      window.AionPremisa9.EJEMPLOS[Number(idx)].programa;
    renderPremisa9();
    renderCapas();
  });

  el('premisa9-run').addEventListener('click', function () {
    var result = premisa9.run(el('premisa9-program').value);
    el('premisa9-output').innerHTML = result.ok
      ? '<ol class="logs">' + result.steps.map(function (s) {
          return '<li class="' + (s.error ? 'error' : 'success') + '">' +
            escapeHtml(s.raw) + ' → ' + escapeHtml(s.result) + '</li>';
        }).join('') + '</ol>'
      : '<p class="note" role="alert">Programa rechazado, no se ejecutó ' +
        'nada: ' + result.errors.map(function (e) {
          return 'línea ' + e.line + ': ' + escapeHtml(e.message);
        }).join('; ') + '</p>';
    render(); save();
  });

  el('premisa9-proposals').addEventListener('click', function (event) {
    var target = event.target;
    if (!target.getAttribute) return;
    var approveId = target.getAttribute('data-p9-approve');
    var rejectId = target.getAttribute('data-p9-reject');
    try {
      if (approveId) premisa9.approveProposal(approveId);
      else if (rejectId) premisa9.rejectProposal(rejectId);
    } catch (error) {
      machine.log('error', error.message);
      el('premisa9-output').innerHTML =
        '<p class="note" role="alert">' + escapeHtml(error.message) + '</p>';
    }
    render(); save();
  });


  // --- Capas del tiempo: lineal, circular, cruzado y bucles ---
  function renderCapas() {
    var box = el('capas-svg');
    if (!box || !window.AionTiempo) return;
    var duracion = Math.max(1, Number(el('capas-duracion').value) || 60);
    var periodo = Math.max(1, Number(el('capas-periodo').value) || 15);
    var inicio = Date.now() - duracion * 30000; // mitad de la duración
    var capas = window.AionTiempo.capas(duracion, periodo, Date.now(), inicio);
    box.innerHTML = window.AionTiempo.svgCruzado(
      duracion, periodo, 300, Date.now(), inicio);
    el('capas-resumen').innerHTML =
      '<p class="note">Lineal: ' +
      Math.round(capas.lineal.progreso * 100) + '% de ' + duracion +
      ' min · Circular: ciclo ' + capas.circular.ciclo + ', fase ' +
      Math.round(capas.circular.faseGrados) + '° de ' + periodo +
      ' min · Cruzado: vuelta ' + capas.cruzado.punto.vuelta +
      ' de ' + capas.cruzado.vueltasTotales +
      ' en la hélice.</p>';
    var bucles = premisa9.bucles || [];
    el('capas-bucles').innerHTML = bucles.length
      ? bucles.map(function (b) {
          return '<article class="automation"><h3>' + escapeHtml(b.accion) +
            ' <span class="badge">' + escapeHtml(b.estado) + '</span></h3>' +
            '<p class="note">cada ' + b.cadaMin + ' min · vuelta ' +
            b.vueltasHechas + '/' + b.veces +
            (b.proximaVueltaEn ? ' · próxima: ' +
              escapeHtml(formatWhen(b.proximaVueltaEn)) : '') +
            '</p>' + (b.estado === 'activo'
              ? '<div class="actions"><button type="button" ' +
                'class="small danger" data-bucle-cancel="' +
                escapeHtml(b.id) + '">Cancelar bucle</button></div>' : '') +
            '</article>';
        }).join('')
      : '<p class="note">Sin bucles todavía. Crea uno desde Premisa 9: ' +
        '<code>AUTOMATIZAR contar-capitulos CADA 60 VECES 3</code>.</p>';
  }
  el('capas-bucles').addEventListener('click', function (event) {
    var id = event.target.getAttribute &&
      event.target.getAttribute('data-bucle-cancel');
    if (!id) return;
    try { premisa9.cancelarBucle(id); } catch (error) {
      machine.log('error', error.message);
    }
    render(); save();
  });
  el('capas-duracion').addEventListener('input', renderCapas);
  el('capas-periodo').addEventListener('input', renderCapas);

  // BotBit + Ondas + motor MP4 (añadido sin quitar nada).
  function botbitOut(html) { el('botbit-output').innerHTML = html; }
  function esc(texto) {
    return String(texto).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;',
        '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  el('ondas-run').addEventListener('click', function () {
    try {
      var r = window.AionOndas.ejecutar(el('ondas-program').value);
      botbitOut('<ul class="plain">' + r.senales.map(function (s) {
        return '<li>' + s.glifo + ' <strong>' + s.portadora + '</strong> ' +
          esc(s.mensaje) + ' <span class="note">(' + s.esfera + ', suma ' +
          s.suma + ')</span></li>';
      }).join('') + '</ul><p class="note">Escuchado: ' +
        r.escuchado.length + ' onda(s) íntegra(s).</p>');
      machine.log('info', 'Ondas: ' + r.senales.length + ' señal(es) emitida(s)');
    } catch (error) { botbitOut('<p class="note">' + esc(error.message) + '</p>'); }
  });
  el('ondas-sonido').addEventListener('click', function () {
    try {
      var r = window.AionOndas.ejecutar(el('ondas-program').value);
      window.AionOndas.reproducir(r.senales).then(function (res) {
        botbitOut('<p class="note">Sonando ' + res.notas +
          ' onda(s): magnética grave, cósmica media, luz aguda.</p>');
      }).catch(function (error) {
        botbitOut('<p class="note">' + esc(error.message) + '</p>');
      });
    } catch (error) { botbitOut('<p class="note">' + esc(error.message) + '</p>'); }
  });
  el('ondas-adapt').addEventListener('click', function () {
    try {
      el('ondas-program').value = window.AionOndas.premisa9AOndas(
        el('premisa9-program').value);
      botbitOut('<p class="note">Programa Premisa 9 adaptado a Ondas. ' +
        'Pulsa «Emitir y escuchar».</p>');
    } catch (error) { botbitOut('<p class="note">' + esc(error.message) + '</p>'); }
  });
  el('botbit-colonia').addEventListener('click', function () {
    var semilla = window.AionBotBit.crearBot({ nombre: 'Aion', tarea: 'observar' });
    var colonia = window.AionBotBit.colonia(semilla,
      { paradaTotal: !!machine.paused });
    botbitOut('<p>Colonia BotBit: <strong>' + colonia.length + '</strong> bot(s)' +
      (machine.paused ? ' — parada total activa: no se replicó ninguno.' :
        ', generaciones 0–' + Math.max.apply(null,
          colonia.map(function (b) { return b.generacion; })) +
        ', presupuesto acotado y autoreparación desde la semilla.') + '</p>');
    machine.log('info', 'BotBit: colonia de ' + colonia.length + ' bot(s)');
  });
  el('botbit-video').addEventListener('click', function () {
    botbitOut('<p class="note">Generando video del E-book…</p>');
    window.AionBotBit.generarVideo(window.AionBotBit.GUION_EBOOK)
      .then(function (r) {
        var link = document.createElement('a');
        link.href = URL.createObjectURL(r.blob);
        link.download = 'aion-ebook.' + r.extension;
        link.click();
        URL.revokeObjectURL(link.href);
        botbitOut('<p>Video generado: <strong>aion-ebook.' + r.extension +
          '</strong> (' + r.plan.escenas.length + ' escenas, ' +
          r.plan.segundosTotales + ' s). Se descargó localmente.</p>');
        machine.log('info', 'Motor MP4: video ' + r.extension + ' generado');
      })
      .catch(function (error) {
        botbitOut('<p class="note">' + esc(error.message) + '</p>');
      });
  });
  function generarVideoContinuidad(formato) {
    var plan = window.AionVideo.plan(formato);
    botbitOut('<p class="note">Generando video ' + formato + ' (' +
      plan.escenas.length + ' escenas, ' + plan.segundosTotales +
      ' s) con Kael, Sigrid, Ixchel y El Olvido…</p>');
    window.AionVideo.generar(formato).then(function (r) {
      var link = document.createElement('a');
      link.href = URL.createObjectURL(r.blob);
      link.download = 'aion-video-' + formato + '.' + r.extension;
      link.click();
      URL.revokeObjectURL(link.href);
      botbitOut('<p>Video ' + formato + ' generado: <strong>aion-video-' +
        formato + '.' + r.extension + '</strong> (' + r.plan.ancho + '×' +
        r.plan.alto + ', ' + r.plan.segundosTotales +
        ' s). Se descargó localmente.</p>');
      machine.log('info', 'Motor de video ' + formato + ': ' +
        r.extension + ' generado');
    }).catch(function (error) {
      botbitOut('<p class="note">' + esc(error.message) + '</p>');
    });
  }
  el('video-largo').addEventListener('click', function () {
    generarVideoContinuidad('largo');
  });
  el('video-corto').addEventListener('click', function () {
    generarVideoContinuidad('corto');
  });

  // --- Motores recicladores y ChatIA ---
  var catalogo = window.AionReciclador.catalogoAion(window.AionVideo);
  var agenteReciclador = new window.AionReciclador.AgenteReciclador(catalogo);
  var agenteGuion = new window.AionReciclador.AgenteGuion(catalogo);
  var chatia = new window.AionChatIA.ChatIA();
  function recicladorOut(html) { el('reciclador-output').innerHTML = html; }
  function mostrarPlanReciclaje() {
    var plan = agenteReciclador.plan();
    recicladorOut('<p><strong>' + plan.length +
      ' activos reutilizables</strong> (huella anti-duplicados):</p><ul>' +
      plan.map(function (p) {
        return '<li>' + esc(p.activo) + ' (' + esc(p.tipo) + ') → ' +
          esc(p.reutilizarComo.join(', ')) + '</li>';
      }).join('') + '</ul>');
    machine.log('info', 'Agente reciclador: plan de ' + plan.length +
      ' activos');
  }
  el('reciclar-plan').addEventListener('click', mostrarPlanReciclaje);
  el('reciclar-guion').addEventListener('click', function () {
    recicladorOut('<pre>' + esc(agenteGuion.guion()) + '</pre>');
  });
  el('chatia-enviar').addEventListener('click', function () {
    var mensaje = el('chatia-input').value.trim();
    if (!mensaje) return;
    var r = chatia.responder(mensaje);
    el('chatia-output').innerHTML = '<p><strong>Tú:</strong> ' +
      esc(mensaje) + '</p><p><strong>ChatIA:</strong> ' +
      esc(r.respuesta) + '</p>';
    machine.log('info', 'ChatIA: ' + (r.accion || 'respuesta'));
    if (r.accion === 'generar-video-corto') generarVideoContinuidad('corto');
    if (r.accion === 'generar-video-largo') generarVideoContinuidad('largo');
    if (r.accion === 'plan-reciclaje') mostrarPlanReciclaje();
    if (r.accion === 'tokens') el('atomos-tokens').click();
  });

  // --- Átomos, protones y fotones: energía → metadatos → token ---
  function planAtomos(formato) {
    return window.AionAtomos.planIlimitado(window.AionVideo, formato,
      Math.max(1, Number(el('atomos-escenas').value) || 24),
      Number(el('atomos-semilla').value) || 9);
  }
  el('atomos-tokens').addEventListener('click', function () {
    var p = planAtomos('largo');
    el('atomos-output').innerHTML = '<p><strong>' + p.escenas.length +
      ' tokens AION</strong> (semilla ' + p.semilla + '):</p><ul>' +
      p.escenas.slice(0, 12).map(function (e) {
        return '<li>' + esc(e.token) + ' · ⚛' + e.metadatos.atomos +
          ' ⊕' + e.metadatos.protones + ' γ' + e.metadatos.fotones +
          ' · ' + e.metadatos.energia + ' eV</li>';
      }).join('') + '</ul>';
    machine.log('info', 'Átomos: ' + p.escenas.length + ' tokens generados');
  });
  function videoIlimitado(formato) {
    var p = planAtomos(formato);
    el('atomos-output').innerHTML = '<p class="note">Generando video ' +
      formato + ' de ' + p.escenas.length + ' escenas (' +
      p.segundosTotales + ' s)…</p>';
    window.AionVideo.generar(formato, p).then(function (r) {
      var link = document.createElement('a');
      link.href = URL.createObjectURL(r.blob);
      link.download = 'aion-video-' + formato + '-ilimitado.' + r.extension;
      link.click();
      URL.revokeObjectURL(link.href);
      el('atomos-output').innerHTML = '<p>Video ' + formato +
        ' ilimitado generado con ' + p.tokens.length +
        ' tokens. Descargado localmente.</p>';
      machine.log('info', 'Átomos: video ' + formato + ' ilimitado, ' +
        p.tokens.length + ' tokens');
    }).catch(function (error) {
      el('atomos-output').innerHTML = '<p class="note">' +
        esc(error.message) + '</p>';
    });
  }
  el('atomos-largo').addEventListener('click', function () {
    videoIlimitado('largo');
  });
  el('atomos-corto').addEventListener('click', function () {
    videoIlimitado('corto');
  });
  el('capas-video').addEventListener('click', function () {
    var p = window.AionCapas.planCapas(window.AionAtomos,
      window.AionVideo, 'corto',
      Math.max(1, Number(el('atomos-escenas').value) || 5),
      Number(el('atomos-semilla').value) || 9);
    el('atomos-output').innerHTML = '<p class="note">Generando video en ' +
      'capas (' + p.capas.join(' → ') + ') con token independiente…</p>';
    window.AionVideo.generar('corto', p).then(function (r) {
      var link = document.createElement('a');
      link.href = URL.createObjectURL(r.blob);
      link.download = 'aion-video-capas-token.' + r.extension;
      link.click();
      URL.revokeObjectURL(link.href);
      el('atomos-output').innerHTML = '<p>Video en capas generado con ' +
        p.tokens.length + ' tokens independientes de Pecas.</p>';
      machine.log('info', 'Capas: video con ' + p.tokens.length + ' tokens');
    }).catch(function (error) {
      el('atomos-output').innerHTML = '<p class="note">' +
        esc(error.message) + '</p>';
    });
  });

  restore();
  render();
  machine.log('info', 'Panel Edward cargado; Machine en estado ' + machine.state);
})();
