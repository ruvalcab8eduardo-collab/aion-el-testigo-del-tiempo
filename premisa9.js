/*
 * Premisa 9 — lenguaje propio de Aion: El Testigo del Tiempo.
 *
 * Inspirado en una idea: el lenguaje moldea cómo percibimos el tiempo.
 * Premisa 9 es circular y no lineal: nueve premisas (glifos) que se
 * leen en anillo, sin principio ni fin obligatorios, y un programa es
 * una vuelta por el anillo. Pasado, presente y futuro coexisten en el
 * mismo programa, como fotogramas de un universo de bloque.
 *
 * Las 9 premisas:
 *   1 OBSERVAR    mirar el estado sin tocarlo
 *   2 PASADO      el marco de lo ya ejecutado (historial)
 *   3 PRESENTE    el marco de lo que corre o espera ahora
 *   4 FUTURO      el marco de lo programado (automatizaciones)
 *   5 EJECUTAR    encolar una acción registrada en Machine
 *   6 AUTOMATIZAR programar una acción cada N minutos
 *   7 PERMITIR    proponer una regla de permisos (nunca se aplica sola
 *                 si amplía permisos: exige aprobación humana)
 *   8 LIMITAR     restringir: bloquear una acción o parar todo
 *   9 EVOLUCIONAR proponer una regla/premisa derivada del uso; la
 *                 propuesta queda pendiente de aprobación humana
 *
 * Gramática (una sentencia por línea, # comenta):
 *   OBSERVAR [estado|pasado|presente|futuro|lineal|circular|cruzado|bucles]
 *   PASADO | PRESENTE | FUTURO        (fija el marco temporal)
 *   EJECUTAR <accion> [DURANTE <minutos>]   (capa lineal: duración)
 *   AUTOMATIZAR <accion> CADA <minutos> [VECES <vueltas>]
 *        (capa circular; con VECES es un bucle temporal acotado)
 *   PERMITIR <accion> AUTO|PEDIR|BLOQUEAR [DURANTE <minutos>]
 *   LIMITAR <accion> | LIMITAR TODO
 *   EVOLUCIONAR <texto libre>
 *
 * Seguridad: el intérprete ejecuta a través de Machine, así que el
 * protocolo de límites manda siempre: objetivos permitidos, aprobación
 * humana para lo sensible, reglas de permisos vigentes y parada total
 * por encima de todo. Sin red y sin publicación. Cada paso se audita.
 *
 * Funciona en el navegador (window.AionPremisa9) y en Node.
 */
(function (global) {
  'use strict';

  var PREMISAS = [
    { n: 1, palabra: 'OBSERVAR', glifo: '◉', significado: 'Mirar el estado sin tocarlo' },
    { n: 2, palabra: 'PASADO', glifo: '◐', significado: 'Marco de lo ya ejecutado' },
    { n: 3, palabra: 'PRESENTE', glifo: '●', significado: 'Marco de lo que corre o espera' },
    { n: 4, palabra: 'FUTURO', glifo: '◑', significado: 'Marco de lo programado' },
    { n: 5, palabra: 'EJECUTAR', glifo: '▶', significado: 'Encolar una acción en Machine' },
    { n: 6, palabra: 'AUTOMATIZAR', glifo: '↻', significado: 'Programar una acción cada N minutos' },
    { n: 7, palabra: 'PERMITIR', glifo: '◇', significado: 'Proponer una regla de permisos' },
    { n: 8, palabra: 'LIMITAR', glifo: '⬢', significado: 'Restringir o parar todo' },
    { n: 9, palabra: 'EVOLUCIONAR', glifo: '✦', significado: 'Proponer evolución; un humano aprueba' }
  ];
  var PALABRAS = PREMISAS.map(function (p) { return p.palabra; });
  var MODOS = { AUTO: 'auto', PEDIR: 'ask', BLOQUEAR: 'block' };

  var EJEMPLOS = [
    {
      titulo: 'Observar el bloque',
      programa: '# Pasado, presente y futuro en una sola vuelta\n' +
        'PASADO\nOBSERVAR pasado\nPRESENTE\nOBSERVAR estado\n' +
        'FUTURO\nOBSERVAR futuro'
    },
    {
      titulo: 'Ejecutar y automatizar',
      programa: 'OBSERVAR estado\nEJECUTAR revisar-estado\n' +
        'AUTOMATIZAR contar-capitulos CADA 60'
    },
    {
      titulo: 'Video automatizado',
      programa: '# Genera el corto ahora y programa el largo\n' +
        'EJECUTAR generar-video-corto\n' +
        'AUTOMATIZAR generar-video-largo CADA 1440'
    },
    {
      titulo: 'Capas y bucles del tiempo',
      programa: '# Lineal, circular y cruzado coexisten\n' +
        'OBSERVAR lineal\nOBSERVAR circular\nOBSERVAR cruzado\n' +
        'EJECUTAR revisar-estado DURANTE 30\n' +
        'AUTOMATIZAR contar-capitulos CADA 60 VECES 3\n' +
        'OBSERVAR bucles'
    },
    {
      titulo: 'Límites y evolución',
      programa: 'LIMITAR simular-error\n' +
        'PERMITIR revisar-estado AUTO DURANTE 120\n' +
        'EVOLUCIONAR revisar el estado cada mañana sin pedir permiso'
    }
  ];

  function normalize(word) {
    return String(word || '').toUpperCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  /*
   * Analiza un programa. Devuelve { ok, statements, errors }.
   * Cada sentencia: { line, premisa, args, raw }. No ejecuta nada.
   */
  function parse(source) {
    var statements = [];
    var errors = [];
    String(source || '').split(/\r?\n/).forEach(function (rawLine, i) {
      var line = i + 1;
      var text = rawLine.split('#')[0].trim();
      if (!text) return;
      var parts = text.split(/\s+/);
      var premisa = normalize(parts[0]);
      var rest = parts.slice(1);
      if (PALABRAS.indexOf(premisa) === -1) {
        errors.push({ line: line, message: 'Premisa desconocida: ' + parts[0] +
          ' (las 9 son: ' + PALABRAS.join(', ') + ')' });
        return;
      }
      var stmt = { line: line, premisa: premisa, args: rest, raw: text };
      var err = validate(stmt);
      if (err) errors.push({ line: line, message: err });
      else statements.push(stmt);
    });
    if (!statements.length && !errors.length) {
      errors.push({ line: 0, message: 'Programa vacío: escribe al menos una premisa.' });
    }
    return { ok: errors.length === 0, statements: statements, errors: errors };
  }

  function validate(stmt) {
    var a = stmt.args;
    switch (stmt.premisa) {
      case 'OBSERVAR':
        if (a.length > 1) return 'OBSERVAR acepta como máximo un marco: estado, pasado, presente, futuro, lineal, circular, cruzado o bucles.';
        if (a.length === 1 && ['ESTADO', 'PASADO', 'PRESENTE', 'FUTURO',
            'LINEAL', 'CIRCULAR', 'CRUZADO', 'BUCLES']
            .indexOf(normalize(a[0])) === -1) {
          return 'Marco no válido para OBSERVAR: ' + a[0];
        }
        return null;
      case 'PASADO': case 'PRESENTE': case 'FUTURO':
        return a.length ? stmt.premisa + ' no lleva argumentos.' : null;
      case 'EJECUTAR':
        if (a.length === 1) return null;
        if (a.length === 3 && normalize(a[1]) === 'DURANTE' &&
            /^\d+$/.test(a[2]) && Number(a[2]) >= 1) return null;
        return 'Sintaxis: EJECUTAR <accion> [DURANTE <minutos>] (capa lineal).';
      case 'AUTOMATIZAR':
        if ((a.length !== 3 && a.length !== 5) || normalize(a[1]) !== 'CADA') {
          return 'Sintaxis: AUTOMATIZAR <accion> CADA <minutos> [VECES <vueltas>].';
        }
        if (!/^\d+$/.test(a[2]) || Number(a[2]) < 1) {
          return 'Los minutos de AUTOMATIZAR deben ser un entero positivo.';
        }
        if (a.length === 5 && (normalize(a[3]) !== 'VECES' ||
            !/^\d+$/.test(a[4]) || Number(a[4]) < 1 || Number(a[4]) > 100)) {
          return 'VECES necesita vueltas enteras entre 1 y 100: ' +
            'ningún bucle de Aion es infinito.';
        }
        return null;
      case 'PERMITIR':
        if (a.length !== 2 && a.length !== 4) {
          return 'Sintaxis: PERMITIR <accion> AUTO|PEDIR|BLOQUEAR [DURANTE <minutos>].';
        }
        if (!MODOS[normalize(a[1])]) return 'Modo no válido: ' + a[1] + ' (AUTO, PEDIR o BLOQUEAR).';
        if (a.length === 4 && (normalize(a[2]) !== 'DURANTE' || !/^\d+$/.test(a[3]))) {
          return 'Sintaxis: DURANTE <minutos> con minutos enteros positivos.';
        }
        return null;
      case 'LIMITAR':
        return a.length === 1 ? null
          : 'Sintaxis: LIMITAR <accion> o LIMITAR TODO.';
      case 'EVOLUCIONAR':
        return a.length ? null : 'EVOLUCIONAR necesita describir la propuesta.';
      default:
        return 'Premisa no soportada: ' + stmt.premisa;
    }
  }

  var proposalCounter = 0;
  function proposalId() {
    proposalCounter += 1;
    return 'p9-' + Date.now().toString(36) + '-' + proposalCounter.toString(36);
  }

  /*
   * Intérprete. Ejecuta a través de Machine (límites y permisos mandan)
   * y, si se le da, de Automations. Las propuestas de PERMITIR que
   * amplían permisos y las de EVOLUCIONAR nunca se aplican solas:
   * quedan pendientes hasta que una persona las apruebe.
   */
  function Premisa9(machine, automations) {
    this.machine = machine;
    this.automations = automations || null;
    this.proposals = []; // { id, kind, detail, rule?, status, createdAt }
    this.bucles = []; // bucles temporales acotados (capa circular)
    this.marco = 'presente';
    // Bucle vivo: cada ejecución terminada de su automatización cuenta
    // como una vuelta; al completar las vueltas, el bucle se cierra y
    // su automatización se pausa sola. Nunca gira para siempre.
    var self = this;
    if (machine.on) {
      machine.on(function (event) {
        if (event.type !== 'execution' || !event.payload) return;
        var execution = event.payload;
        var terminal = ['success', 'error', 'blocked', 'rejected', 'cancelled'];
        if (terminal.indexOf(execution.status) === -1) return;
        var automationId = execution.params && execution.params.automationId;
        if (!automationId) return;
        self.bucles.forEach(function (bucle) {
          if (bucle.estado !== 'activo' ||
              bucle.automationId !== automationId) return;
          tiempo().registrarVuelta(bucle);
          self._audit('premisa9-bucle-vuelta',
            'Bucle ' + bucle.accion + ': vuelta ' + bucle.vueltasHechas +
            '/' + bucle.veces + ' (' + execution.status + ').');
          if (bucle.estado === 'completado' && self.automations) {
            try { self.automations.pause(automationId); } catch (e) { /* ya no existe */ }
            self._audit('premisa9-bucle-completado',
              'Bucle completado y cerrado: ' + bucle.accion + ' (' +
              bucle.veces + ' vueltas). Su automatización quedó pausada.');
          }
        });
      });
    }
  }

  Premisa9.prototype._audit = function (type, detail) {
    if (this.machine._audit) this.machine._audit(type, detail);
    this.machine.log('info', '[Premisa 9] ' + detail);
  };

  Premisa9.prototype._propose = function (kind, detail, rule) {
    var proposal = {
      id: proposalId(), kind: kind, detail: detail,
      rule: rule || null, status: 'pending',
      createdAt: new Date().toISOString()
    };
    this.proposals.unshift(proposal);
    this._audit('premisa9-proposal',
      'Propuesta pendiente de aprobación humana: ' + detail);
    return proposal;
  };

  // Solo una persona aprueba. Si la propuesta trae regla, se crea con
  // confirmación humana (y Machine sigue exigiendo expiración si es
  // auto-aprobación sensible: sin DURANTE, la aprobación falla y la
  // propuesta sigue pendiente).
  Premisa9.prototype.approveProposal = function (id) {
    var proposal = this._byId(id);
    if (!proposal || proposal.status !== 'pending') {
      throw new Error('No hay una propuesta pendiente con ese id.');
    }
    if (proposal.rule) {
      this.machine.setPermissionRule({
        action: proposal.rule.action,
        mode: proposal.rule.mode,
        ttlMinutes: proposal.rule.ttlMinutes || null,
        confirmSensitive: true
      });
    }
    proposal.status = 'approved';
    this._audit('premisa9-approved',
      'Propuesta aprobada por una persona: ' + proposal.detail);
    return proposal;
  };

  Premisa9.prototype.rejectProposal = function (id) {
    var proposal = this._byId(id);
    if (!proposal || proposal.status !== 'pending') {
      throw new Error('No hay una propuesta pendiente con ese id.');
    }
    proposal.status = 'rejected';
    this._audit('premisa9-rejected',
      'Propuesta rechazada por una persona: ' + proposal.detail);
    return proposal;
  };

  // Cancelar un bucle también pausa su automatización.
  Premisa9.prototype.cancelarBucle = function (id) {
    var bucle = null;
    this.bucles.forEach(function (b) { if (b.id === id) bucle = b; });
    if (!bucle || bucle.estado !== 'activo') {
      throw new Error('No hay un bucle activo con ese id.');
    }
    tiempo().cancelarBucle(bucle);
    if (bucle.automationId && this.automations) {
      try { this.automations.pause(bucle.automationId); } catch (e) { /* ya no existe */ }
    }
    this._audit('premisa9-bucle-cancelado',
      'Bucle cancelado por una persona: ' + bucle.accion + ' en la vuelta ' +
      bucle.vueltasHechas + '/' + bucle.veces + '.');
    return bucle;
  };

  Premisa9.prototype._byId = function (id) {
    for (var i = 0; i < this.proposals.length; i += 1) {
      if (this.proposals[i].id === id) return this.proposals[i];
    }
    return null;
  };

  Premisa9.prototype.snapshot = function () {
    return { proposals: this.proposals, marco: this.marco, bucles: this.bucles };
  };

  Premisa9.prototype.restore = function (snapshot) {
    if (!snapshot) return;
    this.proposals = (snapshot.proposals || []).filter(function (p) {
      return p && p.id && p.status;
    });
    if (snapshot.marco) this.marco = snapshot.marco;
    this.bucles = (snapshot.bucles || []).filter(function (b) {
      return b && b.id && b.estado;
    });
  };

  /*
   * Ejecuta un programa. Devuelve { ok, errors, steps } donde cada paso
   * registra premisa, resultado y, si aplica, la ejecución de Machine.
   * Con la parada total activa, EJECUTAR/AUTOMATIZAR no arrancan nada:
   * Machine decide (cola cancelada / aprobación pendiente) y el paso
   * lo refleja; LIMITAR TODO activa la parada.
   */
  Premisa9.prototype.run = function (source) {
    var parsed = parse(source);
    if (!parsed.ok) {
      this._audit('premisa9-error', 'Programa rechazado: ' +
        parsed.errors.map(function (e) {
          return 'línea ' + e.line + ': ' + e.message;
        }).join('; '));
      return { ok: false, errors: parsed.errors, steps: [] };
    }
    var steps = [];
    var self = this;
    parsed.statements.forEach(function (stmt) {
      steps.push(self._step(stmt));
    });
    return { ok: true, errors: [], steps: steps };
  };

  Premisa9.prototype._step = function (stmt) {
    var a = stmt.args;
    var step = { line: stmt.line, premisa: stmt.premisa, raw: stmt.raw };
    try {
      switch (stmt.premisa) {
        case 'PASADO': case 'PRESENTE': case 'FUTURO':
          this.marco = stmt.premisa.toLowerCase();
          step.result = 'Marco temporal: ' + this.marco +
            ' (los tres coexisten en el bloque)';
          break;
        case 'OBSERVAR':
          step.result = this._observe(a.length ? normalize(a[0]).toLowerCase()
            : this.marco);
          break;
        case 'EJECUTAR': {
          var duracionMin = a.length === 3 ? Number(a[2]) : null;
          var execution = this.machine.enqueue(a[0],
            { premisa9: stmt.raw, duracionMin: duracionMin }, 'premisa-9');
          step.executionId = execution.id;
          if (duracionMin) step.duracionMin = duracionMin;
          step.result = 'Machine: ' + a[0] + ' → ' + execution.status +
            (duracionMin ? ' (capa lineal: duración ' + duracionMin + ' min)' : '') +
            (execution.error ? ' (' + execution.error + ')' : '');
          break;
        }
        case 'AUTOMATIZAR': {
          if (!this.automations) throw new Error('Automatizaciones no disponibles.');
          if (this.machine.paused) {
            step.result = 'Parada total activa: no se programa nada.';
            break;
          }
          var item = this.automations.create({
            name: 'Premisa 9: ' + a[0],
            action: a[0],
            params: a[0] === 'contar-capitulos' ? { total: 27 } : {},
            intervalMinutes: Number(a[2]),
            enabled: true
          });
          step.result = 'Automatización creada: ' + a[0] + ' cada ' +
            a[2] + ' min (próxima: ' + (item.nextRunAt || '—') + ')';
          if (a.length === 5) {
            var bucle = tiempo().crearBucle({
              accion: a[0], cadaMin: Number(a[2]), veces: Number(a[4])
            });
            bucle.automationId = item.id;
            this.bucles.unshift(bucle);
            step.bucleId = bucle.id;
            step.result += ' Bucle temporal acotado: ' + bucle.veces +
              ' vueltas, se cierra solo (nunca infinito).';
            this._audit('premisa9-bucle', 'Bucle creado: ' + a[0] +
              ' cada ' + a[2] + ' min, ' + bucle.veces + ' vueltas.');
          }
          break;
        }
        case 'PERMITIR': {
          var mode = MODOS[normalize(a[1])];
          var ttl = a.length === 4 ? Number(a[3]) : null;
          if (mode === 'block') {
            // Restringir es seguro: se aplica y queda auditado.
            this.machine.setPermissionRule(
              { action: a[0], mode: 'block', ttlMinutes: ttl });
            step.result = 'Regla aplicada (restringe): ' + a[0] + ' → bloquear';
          } else {
            // Ampliar permisos nunca se aplica solo desde un programa.
            var proposal = this._propose('permission',
              'PERMITIR ' + a[0] + ' ' + normalize(a[1]) +
              (ttl ? ' DURANTE ' + ttl + ' min' : ''),
              { action: a[0], mode: mode, ttlMinutes: ttl });
            step.proposalId = proposal.id;
            step.result = 'Propuesta creada, pendiente de tu aprobación: ' +
              proposal.detail;
          }
          break;
        }
        case 'LIMITAR':
          if (normalize(a[0]) === 'TODO') {
            this.machine.emergencyStop('LIMITAR TODO desde Premisa 9');
            if (this.automations) this.automations.pauseAll();
            step.result = 'Parada total activada.';
          } else {
            this.machine.setPermissionRule({ action: a[0], mode: 'block' });
            step.result = 'Acción limitada (bloqueada): ' + a[0];
          }
          break;
        case 'EVOLUCIONAR': {
          var text = a.join(' ');
          var evo = this._propose('evolution', 'EVOLUCIONAR: ' + text, null);
          step.proposalId = evo.id;
          step.result = 'Propuesta de evolución registrada; no se aplica ' +
            'sola, espera tu aprobación.';
          break;
        }
        default:
          throw new Error('Premisa no soportada: ' + stmt.premisa);
      }
    } catch (error) {
      step.error = error.message;
      step.result = 'Error: ' + error.message;
    }
    this._audit('premisa9-step', 'Línea ' + step.line + ' ' + step.raw +
      ' → ' + step.result);
    return step;
  };

  Premisa9.prototype._observe = function (marco) {
    var m = this.machine;
    if (marco === 'lineal' || marco === 'circular' || marco === 'cruzado') {
      var capas = tiempo().capas(60, 15);
      if (marco === 'lineal') {
        return 'Capa lineal (60 min): transcurridos ' +
          Math.round(capas.lineal.transcurridoMs / 60000) + ' min, quedan ' +
          Math.round(capas.lineal.restanteMs / 60000) + ' min (' +
          Math.round(capas.lineal.progreso * 100) + '%).';
      }
      if (marco === 'circular') {
        return 'Capa circular (periodo 15 min): ciclo ' +
          capas.circular.ciclo + ', fase ' +
          Math.round(capas.circular.faseGrados) + '°.';
      }
      return 'Capa cruzada (circular × lineal = hélice): vuelta ' +
        capas.cruzado.punto.vuelta + ', fase ' +
        Math.round(capas.cruzado.punto.anguloGrados) + '°, altura lineal ' +
        Math.round(capas.cruzado.punto.altura * 100) +
        '%. Regresas a la fase, no al pasado.';
    }
    if (marco === 'bucles') {
      var activos = this.bucles.filter(function (b) {
        return b.estado === 'activo';
      });
      return 'Bucles temporales: ' + activos.length + ' activos' +
        (activos.length ? '; el más reciente: ' + activos[0].accion +
          ' cada ' + activos[0].cadaMin + ' min, vuelta ' +
          activos[0].vueltasHechas + '/' + activos[0].veces
          : ' (ninguno: crea uno con AUTOMATIZAR <accion> CADA <min> VECES <n>)');
    }
    if (marco === 'pasado') {
      var done = m.executions.filter(function (e) {
        return ['success', 'error', 'blocked', 'rejected', 'cancelled']
          .indexOf(e.status) !== -1;
      });
      return 'Pasado: ' + done.length + ' ejecuciones terminadas' +
        (done.length ? '; la más reciente: ' + done[0].action + ' (' +
          done[0].status + ')' : ' (todavía ninguna)');
    }
    if (marco === 'futuro') {
      if (!this.automations) return 'Futuro: automatizaciones no disponibles.';
      var items = this.automations.list().filter(function (i) { return i.enabled; });
      return 'Futuro: ' + items.length + ' automatizaciones activas' +
        (items.length ? '; próxima: ' + items[0].name + ' en ' +
          (items[0].nextRunAt || '—') : ' (todavía ninguna)');
    }
    if (marco === 'presente') {
      var stats = m.stats();
      return 'Presente: Machine ' + m.state + ', corriendo ' + stats.running +
        ', en cola ' + stats.queued + ', esperando aprobación ' +
        stats['awaiting-approval'] +
        (m.paused ? ', PARADA TOTAL activa' : '');
    }
    var s = m.stats();
    return 'Estado: Machine ' + m.state + ', ' + s.total +
      ' ejecuciones en el bloque (' + s.success + ' completadas, ' +
      s.error + ' con error, ' + s.blocked + ' bloqueadas)' +
      (m.paused ? ', PARADA TOTAL activa' : '');
  };

  /*
   * Representación circular propia: las 9 premisas en anillo (SVG).
   * Si se pasa un programa, las premisas usadas se iluminan en orden.
   */
  function ringSvg(source, size) {
    size = size || 260;
    var used = {};
    if (source) {
      parse(source).statements.forEach(function (s) { used[s.premisa] = true; });
    }
    var cx = size / 2, cy = size / 2, r = size / 2 - 44;
    var parts = ['<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size +
      '" height="' + size + '" role="img" aria-label="Anillo de las 9 premisas">',
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r +
      '" fill="none" stroke="#444" stroke-width="1.5"/>'];
    PREMISAS.forEach(function (p, i) {
      var angle = (i / PREMISAS.length) * Math.PI * 2 - Math.PI / 2;
      var x = cx + r * Math.cos(angle);
      var y = cy + r * Math.sin(angle);
      var active = !!used[p.palabra];
      parts.push('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) +
        '" r="17" fill="' + (active ? '#ffcc00' : '#111') +
        '" stroke="' + (active ? '#ffcc00' : '#00ffff') + '"/>' +
        '<text x="' + x.toFixed(1) + '" y="' + (y + 5).toFixed(1) +
        '" text-anchor="middle" font-size="15" fill="' +
        (active ? '#000' : '#00ffff') + '">' + p.glifo + '</text>' +
        '<text x="' + x.toFixed(1) + '" y="' + (y + 32).toFixed(1) +
        '" text-anchor="middle" font-size="8.5" fill="#bbb">' +
        p.palabra + '</text>');
    });
    parts.push('<text x="' + cx + '" y="' + (cy + 4) +
      '" text-anchor="middle" font-size="13" fill="#ffcc00">Premisa 9</text></svg>');
    return parts.join('');
  }

  function tiempo() {
    if (typeof module !== 'undefined' && module.exports) {
      return require('./tiempo.js');
    }
    return global.AionTiempo;
  }

  var api = {
    PREMISAS: PREMISAS,
    EJEMPLOS: EJEMPLOS,
    parse: parse,
    Premisa9: Premisa9,
    ringSvg: ringSvg
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.AionPremisa9 = api;
  }
})(typeof window !== 'undefined' ? window : this);
