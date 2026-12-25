/*
 * Machine — motor de ejecución local del Panel Edward (Aion).
 * Sin dependencias, sin red y sin acciones destructivas.
 * Funciona en el navegador (window.AionMachine) y en Node (module.exports)
 * para poder probarse con `node --test app/machine.test.js`.
 */
(function (global) {
  'use strict';

  var counter = 0;

  function uniqueId() {
    counter += 1;
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return 'exec-' + Date.now().toString(36) + '-' + counter.toString(36) +
      '-' + Math.random().toString(36).slice(2, 10);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function Machine(options) {
    options = options || {};
    this.state = 'idle'; // idle | running | paused
    this.actions = {}; // nombre -> function(params, ctx) => resultado o Promise
    this.actionMeta = {}; // nombre -> { sensitive, objective }
    this.queue = []; // ejecuciones en espera (status: queued)
    this.executions = []; // historial completo, la más reciente primero
    this.logs = []; // eventos globales, el más reciente primero
    this.listeners = [];
    this.maxHistory = options.maxHistory || 50;
    this._processing = false;
    /*
     * Protocolo de límites: Machine solo persigue objetivos registrados
     * y permitidos; lo sensible espera aprobación humana, y una parada
     * total detiene la cola y las automatizaciones. Todo queda auditado.
     */
    this.paused = false; // parada total activa
    this.allowedActions = null; // null = todas las registradas; lista = solo esas
    this.audit = []; // registro de auditoría, el más reciente primero
    /*
     * Automatización de permisos: reglas configurables por acción (o '*')
     * con modo auto | ask | block. Lo seguro puede decidirse solo; lo
     * sensible nunca se auto-aprueba por defecto (ver setPermissionRule).
     */
    this.permissionRules = [];
    if (options.allowedActions) this.allowedActions = options.allowedActions.slice();
    if (options.permissionRules) {
      var self = this;
      options.permissionRules.forEach(function (rule) { self.setPermissionRule(rule); });
    }
  }

  Machine.prototype.on = function (listener) {
    this.listeners.push(listener);
    return this;
  };

  Machine.prototype._emit = function (type, payload) {
    var event = { type: type, at: nowIso(), payload: payload || null };
    this.listeners.slice().forEach(function (listener) {
      try { listener(event); } catch (e) { /* un listener no debe tumbar Machine */ }
    });
    return event;
  };

  Machine.prototype.log = function (level, message, executionId) {
    var entry = {
      at: nowIso(),
      level: level, // info | success | error
      message: String(message),
      executionId: executionId || null
    };
    this.logs.unshift(entry);
    if (this.logs.length > this.maxHistory * 4) this.logs.length = this.maxHistory * 4;
    this._emit('log', entry);
    return entry;
  };

  Machine.prototype.register = function (name, handler, meta) {
    if (!name || typeof handler !== 'function') {
      throw new Error('register(nombre, función) requiere un nombre y una función.');
    }
    meta = meta || {};
    this.actions[name] = handler;
    this.actionMeta[name] = {
      sensitive: !!meta.sensitive,
      objective: meta.objective ? String(meta.objective) : ''
    };
    return this;
  };

  Machine.prototype.availableActions = function () {
    return Object.keys(this.actions).sort();
  };

  /* --- Protocolo de límites --- */

  Machine.prototype._audit = function (type, detail, executionId) {
    var entry = {
      at: nowIso(),
      type: type, // stop | resume | blocked | approval-requested | approved | rejected | limits
      detail: String(detail),
      executionId: executionId || null
    };
    this.audit.unshift(entry);
    if (this.audit.length > this.maxHistory * 4) this.audit.length = this.maxHistory * 4;
    this._emit('audit', entry);
    return entry;
  };

  Machine.prototype.isAllowed = function (action) {
    return !this.allowedActions || this.allowedActions.indexOf(action) !== -1;
  };

  Machine.prototype.isSensitive = function (action) {
    return !!(this.actionMeta[action] && this.actionMeta[action].sensitive);
  };

  // Define la lista de objetivos permitidos (null = todas las registradas).
  Machine.prototype.setAllowedActions = function (actions) {
    this.allowedActions = actions ? actions.slice() : null;
    this._audit('limits', 'Objetivos permitidos: ' +
      (this.allowedActions ? this.allowedActions.join(', ') : 'todas las acciones registradas'));
    this.log('info', 'Protocolo de límites actualizado');
    this._emit('limits', this.limits());
    return this.limits();
  };

  /*
   * Automatización de permisos.
   * Modos por acción (o '*' para todas): 'auto' decide sola, 'ask' escala
   * a una persona, 'block' bloquea. Reglas de seguridad:
   * - Una acción sensible NUNCA se auto-aprueba por defecto: crear una
   *   regla 'auto' para ella exige confirmSensitive explícito y expiración
   *   (máx. 24 h); sin eso, la regla se rechaza.
   * - Una regla 'auto' comodín solo auto-aprueba acciones no sensibles;
   *   lo sensible escala a aprobación humana.
   * - Las reglas vencidas dejan de aplicar y su vencimiento queda auditado.
   * - La parada total está por encima: con ella activa ninguna decisión
   *   automática ejecuta nada.
   * Cada decisión automática se audita con la regla que la causó.
   */
  var PERMISSION_MODES = ['auto', 'ask', 'block'];
  var MAX_SENSITIVE_AUTO_MS = 24 * 60 * 60 * 1000;

  Machine.prototype.setPermissionRule = function (data) {
    data = data || {};
    var action = String(data.action || '');
    var mode = String(data.mode || '');
    if (action !== '*' && !this.actions[action]) {
      throw new Error('Acción no registrada: ' + action);
    }
    if (PERMISSION_MODES.indexOf(mode) === -1) {
      throw new Error('Modo de permiso no válido: ' + mode + ' (auto, ask o block)');
    }
    var expiresAt = null;
    if (data.expiresAt) {
      var parsed = new Date(data.expiresAt).getTime();
      if (!isFinite(parsed)) throw new Error('Fecha de expiración no válida.');
      expiresAt = new Date(parsed).toISOString();
    } else if (data.ttlMinutes) {
      var ttl = Number(data.ttlMinutes);
      if (!isFinite(ttl) || ttl <= 0) throw new Error('ttlMinutes debe ser positivo.');
      expiresAt = new Date(Date.now() + ttl * 60000).toISOString();
    }
    var sensitiveAuto = mode === 'auto' && action !== '*' && this.isSensitive(action);
    if (sensitiveAuto && data.confirmSensitive !== true) {
      this._audit('permission-blocked',
        'Regla auto-aprobar rechazada para acción sensible sin confirmación ' +
        'humana explícita: ' + action);
      throw new Error('Una acción sensible no se auto-aprueba por defecto: ' +
        'la regla exige confirmación humana explícita (confirmSensitive).');
    }
    if (sensitiveAuto) {
      if (!expiresAt) {
        throw new Error('Auto-aprobar una acción sensible exige expiración de la regla.');
      }
      if (new Date(expiresAt).getTime() - Date.now() > MAX_SENSITIVE_AUTO_MS) {
        throw new Error('Auto-aprobar una acción sensible dura como máximo 24 horas.');
      }
    }
    // Una regla por acción: crear otra para la misma la reemplaza.
    this.permissionRules = this.permissionRules.filter(function (r) {
      return r.action !== action;
    });
    var rule = {
      id: uniqueId(),
      action: action,
      mode: mode,
      expiresAt: expiresAt,
      confirmSensitive: sensitiveAuto,
      createdAt: nowIso()
    };
    this.permissionRules.push(rule);
    this._audit('rule-created', 'Regla de permisos ' + rule.id + ': ' + action +
      ' → ' + mode + (expiresAt ? ' (vence ' + expiresAt + ')' : ' (sin vencimiento)'));
    this.log('info', 'Regla de permisos creada: ' + action + ' → ' + mode);
    this._emit('limits', this.limits());
    return rule;
  };

  Machine.prototype.removePermissionRule = function (ruleId) {
    var before = this.permissionRules.length;
    this.permissionRules = this.permissionRules.filter(function (r) {
      return r.id !== ruleId;
    });
    if (this.permissionRules.length === before) return false;
    this._audit('rule-removed', 'Regla de permisos eliminada: ' + ruleId);
    this._emit('limits', this.limits());
    return true;
  };

  Machine.prototype.listPermissionRules = function () {
    var now = Date.now();
    return this.permissionRules.map(function (r) {
      return {
        id: r.id, action: r.action, mode: r.mode,
        expiresAt: r.expiresAt, confirmSensitive: !!r.confirmSensitive,
        createdAt: r.createdAt,
        expired: !!(r.expiresAt && new Date(r.expiresAt).getTime() <= now)
      };
    });
  };

  // Regla vigente para una acción: la específica gana sobre el comodín.
  // Las vencidas se retiran y su vencimiento queda auditado una sola vez.
  Machine.prototype._permissionRuleFor = function (action) {
    var now = Date.now();
    var self = this;
    var expired = this.permissionRules.filter(function (r) {
      return r.expiresAt && new Date(r.expiresAt).getTime() <= now;
    });
    if (expired.length) {
      this.permissionRules = this.permissionRules.filter(function (r) {
        return expired.indexOf(r) === -1;
      });
      expired.forEach(function (r) {
        self._audit('rule-expired', 'Regla de permisos vencida ' + r.id + ': ' +
          r.action + ' → ' + r.mode + ' (venció ' + r.expiresAt + ')');
      });
    }
    var specific = null;
    var wildcard = null;
    this.permissionRules.forEach(function (r) {
      if (r.action === action) specific = r;
      else if (r.action === '*') wildcard = r;
    });
    return specific || wildcard;
  };

  /*
   * Decide el permiso de una ejecución según las reglas.
   * Devuelve 'auto' | 'ask' | 'block' y audita la decisión automática.
   */
  Machine.prototype._decidePermission = function (execution) {
    var rule = this._permissionRuleFor(execution.action);
    var sensitive = this.isSensitive(execution.action);
    if (!rule) return sensitive ? 'ask' : 'auto';
    if (rule.mode === 'block') {
      this._audit('permission-blocked', 'Bloqueada por regla ' + rule.id +
        ' (' + rule.action + ' → block): ' + execution.action, execution.id);
      return 'block';
    }
    if (rule.mode === 'ask') {
      this._audit('permission-ask', 'Escalada a humano por regla ' + rule.id +
        ' (' + rule.action + ' → ask): ' + execution.action, execution.id);
      return 'ask';
    }
    // mode === 'auto'
    if (sensitive && !(rule.action === execution.action && rule.confirmSensitive)) {
      // Comodín o regla sin confirmación: lo sensible nunca corre solo.
      this._audit('permission-ask', 'Acción sensible no auto-aprobada por ' +
        'regla ' + rule.id + ' (' + rule.action + ' → auto): escala a humano: ' +
        execution.action, execution.id);
      return 'ask';
    }
    if (this.paused) {
      this._audit('permission-ask', 'Parada total activa: la regla ' + rule.id +
        ' no auto-aprueba nada hasta reanudar: ' + execution.action, execution.id);
      return sensitive ? 'ask' : 'auto';
    }
    this._audit('permission-auto', 'Auto-aprobada por regla ' + rule.id +
      ' (' + rule.action + ' → auto): ' + execution.action, execution.id);
    return 'auto';
  };

  Machine.prototype.limits = function () {
    var self = this;
    return {
      paused: this.paused,
      allowedActions: this.allowedActions ? this.allowedActions.slice() : null,
      objectives: this.availableActions().map(function (name) {
        return {
          action: name,
          objective: self.actionMeta[name].objective,
          sensitive: self.actionMeta[name].sensitive,
          allowed: self.isAllowed(name)
        };
      }),
      pendingApprovals: this.executions.filter(function (e) {
        return e.status === 'awaiting-approval';
      }).length,
      permissionRules: this.listPermissionRules()
    };
  };

  /*
   * Parada total: cancela lo que espera en cola y bloquea todo
   * procesamiento nuevo hasta reanudar. Lo que ya está corriendo no se
   * puede interrumpir en JS: termina, pero nada más arranca tras él.
   */
  Machine.prototype.emergencyStop = function (reason) {
    var self = this;
    this.paused = true;
    var cancelled = 0;
    this.queue.forEach(function (execution) {
      execution.status = 'cancelled';
      execution.finishedAt = nowIso();
      execution.error = 'Cancelada por parada total';
      self._record(execution, 'cancelled', execution.error);
      self._emit('execution', execution);
      cancelled += 1;
    });
    this.queue = [];
    if (!this._processing) this._setState('paused');
    this._audit('stop', 'Parada total activada' + (reason ? ': ' + reason : '') +
      ' (' + cancelled + ' en cola canceladas)');
    this.log('error', 'Parada total: Machine detenida, ' + cancelled + ' en cola canceladas');
    this._emit('limits', this.limits());
    return cancelled;
  };

  Machine.prototype.resumeAll = function () {
    this.paused = false;
    this._audit('resume', 'Machine reanudada por decisión humana');
    this.log('info', 'Machine reanudada');
    // Al reanudar, las aprobaciones pendientes se reevalúan contra las
    // reglas vigentes: solo una regla auto confirmada y no vencida puede
    // aprobarlas sin humano; el resto sigue esperando.
    var self = this;
    this.executions.slice().forEach(function (execution) {
      if (execution.status !== 'awaiting-approval') return;
      if (self._decidePermission(execution) === 'auto') {
        execution.status = 'queued';
        self._record(execution, 'approved',
          'Auto-aprobada al reanudar según regla de permisos vigente');
        self.queue.push(execution);
        self._emit('execution', execution);
      }
    });
    this._emit('limits', this.limits());
    this._process();
  };

  // Compuerta de aprobación humana para acciones sensibles.
  Machine.prototype.approve = function (executionId) {
    var execution = this._byExecutionId(executionId);
    if (!execution || execution.status !== 'awaiting-approval') {
      throw new Error('No hay una aprobación pendiente con ese id.');
    }
    execution.status = 'queued';
    this._record(execution, 'approved', 'Aprobada por una persona');
    this._audit('approved', 'Acción sensible aprobada: ' + execution.action, execution.id);
    this.log('info', 'Aprobada: ' + execution.action, execution.id);
    this.queue.push(execution);
    this._emit('execution', execution);
    this._emit('limits', this.limits());
    this._process();
    return execution;
  };

  Machine.prototype.reject = function (executionId) {
    var execution = this._byExecutionId(executionId);
    if (!execution || execution.status !== 'awaiting-approval') {
      throw new Error('No hay una aprobación pendiente con ese id.');
    }
    execution.status = 'rejected';
    execution.finishedAt = nowIso();
    execution.error = 'Rechazada por una persona';
    this._record(execution, 'rejected', execution.error);
    this._audit('rejected', 'Acción sensible rechazada: ' + execution.action, execution.id);
    this.log('error', 'Rechazada: ' + execution.action, execution.id);
    this._emit('execution', execution);
    this._emit('limits', this.limits());
    return execution;
  };

  Machine.prototype._byExecutionId = function (id) {
    for (var i = 0; i < this.executions.length; i += 1) {
      if (this.executions[i].id === id) return this.executions[i];
    }
    return null;
  };

  /*
   * Encola una ejecución. Cada ejecución conserva (issue #3):
   * id único, fecha/hora, acción, parámetros, estado, duración,
   * resultado, errores, eventos y origen.
   */
  Machine.prototype.enqueue = function (action, params, origin) {
    var execution = {
      id: uniqueId(),
      action: String(action),
      params: params || {},
      // queued | awaiting-approval | running | success | error |
      // blocked | cancelled | rejected
      status: 'queued',
      origin: origin || 'panel',
      createdAt: nowIso(),
      startedAt: null,
      finishedAt: null,
      durationMs: null,
      result: null,
      error: null,
      events: []
    };
    this.executions.unshift(execution);
    if (this.executions.length > this.maxHistory) this.executions.length = this.maxHistory;

    // Límite 1: solo objetivos permitidos. Fuera de la lista, no corre.
    if (!this.isAllowed(execution.action)) {
      execution.status = 'blocked';
      execution.finishedAt = nowIso();
      execution.error = 'Objetivo no permitido por el protocolo de límites: ' +
        execution.action;
      this._record(execution, 'blocked', execution.error);
      this._audit('blocked', execution.error + ' (origen: ' + execution.origin + ')',
        execution.id);
      this.log('error', 'Bloqueada: ' + execution.action, execution.id);
      this._emit('execution', execution);
      this._emit('limits', this.limits());
      return execution;
    }

    // Límite 2: automatización de permisos. La regla vigente decide:
    // auto (solo lo seguro, o lo sensible con confirmación y vigencia),
    // ask (escala a humano) o block. Sin regla: lo sensible pide humano
    // y lo demás corre, como antes.
    var decision = this._decidePermission(execution);
    if (decision === 'block') {
      execution.status = 'blocked';
      execution.finishedAt = nowIso();
      execution.error = 'Bloqueada por regla de permisos: ' + execution.action;
      this._record(execution, 'blocked', execution.error);
      this.log('error', 'Bloqueada por regla: ' + execution.action, execution.id);
      this._emit('execution', execution);
      this._emit('limits', this.limits());
      return execution;
    }
    if (decision === 'ask') {
      execution.status = 'awaiting-approval';
      this._record(execution, 'awaiting-approval',
        'Esperando aprobación humana según protocolo de límites');
      this._audit('approval-requested', 'Aprobación solicitada: ' +
        execution.action + ' (origen: ' + execution.origin + ')', execution.id);
      this.log('info', 'Esperando aprobación: ' + execution.action, execution.id);
      this._emit('execution', execution);
      this._emit('limits', this.limits());
      return execution;
    }

    this._record(execution, 'queued', 'Ejecución encolada: ' + execution.action);
    this.queue.push(execution);
    this.log('info', 'Encolada: ' + execution.action + ' (' + execution.id + ')', execution.id);
    this._emit('execution', execution);
    this._process();
    return execution;
  };

  Machine.prototype._record = function (execution, type, message) {
    execution.events.push({ at: nowIso(), type: type, message: String(message) });
  };

  Machine.prototype._setState = function (state) {
    if (this.state !== state) {
      this.state = state;
      this._emit('state', { state: state });
    }
  };

  Machine.prototype._process = function () {
    var self = this;
    if (this._processing) return;
    // Límite 3: con la parada total activa, nada nuevo arranca.
    if (this.paused) {
      this._setState('paused');
      return;
    }
    var execution = this.queue.shift();
    if (!execution) {
      this._setState('idle');
      return;
    }
    this._processing = true;
    this._setState('running');
    execution.status = 'running';
    execution.startedAt = nowIso();
    var started = Date.now();
    this._record(execution, 'running', 'Ejecución iniciada');
    this.log('info', 'Ejecutando: ' + execution.action, execution.id);
    this._emit('execution', execution);

    var handler = this.actions[execution.action];
    var finish = function (error, result) {
      execution.finishedAt = nowIso();
      execution.durationMs = Date.now() - started;
      if (error) {
        execution.status = 'error';
        execution.error = error && error.message ? error.message : String(error);
        self._record(execution, 'error', execution.error);
        self.log('error', 'Error en ' + execution.action + ': ' + execution.error, execution.id);
      } else {
        execution.status = 'success';
        execution.result = result === undefined ? null : result;
        self._record(execution, 'success', 'Ejecución completada');
        self.log('success', 'Completada: ' + execution.action +
          ' en ' + execution.durationMs + ' ms', execution.id);
      }
      self._processing = false;
      self._emit('execution', execution);
      self._process(); // siguiente en cola, o idle si ya no hay
    };

    if (!handler) {
      finish(new Error('Acción no registrada: ' + execution.action));
      return;
    }
    try {
      var ctx = {
        execution: execution,
        log: function (message) {
          self._record(execution, 'info', message);
          self.log('info', message, execution.id);
        }
      };
      Promise.resolve(handler(execution.params, ctx)).then(
        function (result) { finish(null, result); },
        function (error) { finish(error); }
      );
    } catch (error) {
      finish(error);
    }
  };

  Machine.prototype.stats = function () {
    var stats = {
      queued: 0, running: 0, success: 0, error: 0,
      'awaiting-approval': 0, blocked: 0, cancelled: 0, rejected: 0,
      total: this.executions.length
    };
    this.executions.forEach(function (e) {
      if (Object.prototype.hasOwnProperty.call(stats, e.status)) stats[e.status] += 1;
    });
    return stats;
  };

  Machine.prototype.clearHistory = function () {
    // No borra lo que está en cola, ejecutándose o esperando aprobación.
    // El registro de auditoría tampoco se borra: es la memoria del protocolo.
    this.executions = this.executions.filter(function (e) {
      return e.status === 'queued' || e.status === 'running' ||
        e.status === 'awaiting-approval';
    });
    this.logs = [];
    this.log('info', 'Historial limpiado desde el panel (auditoría conservada)');
    this._emit('history-cleared', null);
  };

  Machine.prototype.snapshot = function () {
    return {
      executions: this.executions,
      logs: this.logs,
      paused: this.paused,
      allowedActions: this.allowedActions,
      permissionRules: this.permissionRules,
      audit: this.audit
    };
  };

  Machine.prototype.restore = function (snapshot) {
    if (!snapshot) return;
    var self = this;
    this.executions = (snapshot.executions || []).slice(0, this.maxHistory).map(function (e) {
      // Una ejecución guardada como queued/running no sobrevivió a la recarga.
      if (e.status === 'queued' || e.status === 'running') {
        e.status = 'error';
        e.error = 'Interrumpida al recargar el panel';
        e.finishedAt = e.finishedAt || nowIso();
        self._record(e, 'error', e.error);
      }
      return e;
    });
    this.logs = (snapshot.logs || []).slice(0, this.maxHistory * 4);
    // El protocolo sobrevive a la recarga: parada, límites y auditoría.
    // Una aprobación pendiente sigue pendiente: no corre sola al abrir.
    this.paused = !!snapshot.paused;
    this.allowedActions = snapshot.allowedActions || null;
    // Las reglas restauradas se revalidan al usarse: vencidas no aplican
    // y lo sensible sin confirmación nunca se auto-aprueba.
    this.permissionRules = (snapshot.permissionRules || []).filter(function (r) {
      return r && PERMISSION_MODES.indexOf(r.mode) !== -1 && r.action;
    });
    this.audit = (snapshot.audit || []).slice(0, this.maxHistory * 4);
    if (this.paused) this._setState('paused');
    this._emit('restored', null);
    this._emit('limits', this.limits());
  };

  /*
   * Automations — automatizaciones programables sobre Machine.
   * Cada automatización ejecuta una acción registrada cada cierto número
   * de minutos mientras el panel esté abierto. Sin red ni efectos reales:
   * solo encola acciones seguras de Machine con origen "automatización".
   * El reloj y los timers son inyectables para probar sin esperar de verdad.
   */
  var MIN_INTERVAL_MINUTES = 1;
  var MAX_INTERVAL_MINUTES = 10080; // una semana

  function validateAutomation(machine, data) {
    var name = String(data.name || '').trim();
    if (!name) throw new Error('La automatización necesita un nombre.');
    if (name.length > 80) throw new Error('El nombre no puede pasar de 80 caracteres.');
    var action = String(data.action || '');
    if (!machine.actions[action]) {
      throw new Error('Acción no registrada: ' + action);
    }
    var interval = Number(data.intervalMinutes);
    if (!isFinite(interval) || interval < MIN_INTERVAL_MINUTES ||
        interval > MAX_INTERVAL_MINUTES) {
      throw new Error('El intervalo debe estar entre ' + MIN_INTERVAL_MINUTES +
        ' y ' + MAX_INTERVAL_MINUTES + ' minutos.');
    }
    return { name: name, action: action, intervalMinutes: interval };
  }

  function Automations(machine, options) {
    options = options || {};
    this.machine = machine;
    this.items = []; // automatizaciones, en orden de creación
    this._timers = {}; // id -> timer
    this._now = options.now || function () { return Date.now(); };
    this._setTimeout = options.setTimeout ||
      function (fn, ms) { return setTimeout(fn, ms); };
    this._clearTimeout = options.clearTimeout ||
      function (timer) { clearTimeout(timer); };
    this.onChange = options.onChange || function () {};

    var self = this;
    machine.on(function (event) {
      if (event.type !== 'execution' || !event.payload) return;
      var execution = event.payload;
      var terminal = ['success', 'error', 'blocked', 'rejected', 'cancelled'];
      if (terminal.indexOf(execution.status) === -1 &&
          execution.status !== 'awaiting-approval') return;
      var item = self._byId(execution.params && execution.params.automationId);
      if (!item || item.lastExecutionId !== execution.id) return;
      item.lastStatus = execution.status;
      item.lastFinishedAt = execution.finishedAt;
      item.lastResult = execution.result;
      item.lastError = execution.error;
      // Esperando aprobación sigue pendiente: no se solapa otra encima.
      if (execution.status !== 'awaiting-approval') item.pendingExecutionId = null;
      item.updatedAt = new Date(self._now()).toISOString();
      self.onChange();
    });
  }

  Automations.prototype._byId = function (id) {
    for (var i = 0; i < this.items.length; i += 1) {
      if (this.items[i].id === id) return this.items[i];
    }
    return null;
  };

  Automations.prototype.list = function () {
    return this.items.slice();
  };

  Automations.prototype.create = function (data) {
    data = data || {};
    var valid = validateAutomation(this.machine, data);
    var now = this._now();
    var item = {
      id: uniqueId(),
      name: valid.name,
      action: valid.action,
      params: data.params || {},
      intervalMinutes: valid.intervalMinutes,
      enabled: data.enabled !== false,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      nextRunAt: null,
      lastRunAt: null,
      lastFinishedAt: null,
      lastExecutionId: null,
      lastStatus: null,
      lastResult: null,
      lastError: null,
      pendingExecutionId: null
    };
    this.items.push(item);
    this.machine.log('info', 'Automatización creada: ' + item.name +
      ' (' + item.action + ' cada ' + item.intervalMinutes + ' min)');
    if (item.enabled) this._schedule(item, now + item.intervalMinutes * 60000);
    this.onChange();
    return item;
  };

  Automations.prototype.update = function (id, patch) {
    var item = this._byId(id);
    if (!item) throw new Error('Automatización no encontrada.');
    patch = patch || {};
    var valid = validateAutomation(this.machine, {
      name: patch.name !== undefined ? patch.name : item.name,
      action: patch.action !== undefined ? patch.action : item.action,
      intervalMinutes: patch.intervalMinutes !== undefined
        ? patch.intervalMinutes : item.intervalMinutes
    });
    item.name = valid.name;
    item.action = valid.action;
    item.intervalMinutes = valid.intervalMinutes;
    if (patch.params !== undefined) item.params = patch.params || {};
    if (patch.enabled !== undefined) item.enabled = !!patch.enabled;
    item.updatedAt = new Date(this._now()).toISOString();
    this.machine.log('info', 'Automatización editada: ' + item.name +
      ' (' + item.action + ' cada ' + item.intervalMinutes + ' min)');
    if (item.enabled) {
      this._schedule(item, this._now() + item.intervalMinutes * 60000);
    } else {
      this._unschedule(item);
      item.nextRunAt = null;
    }
    this.onChange();
    return item;
  };

  Automations.prototype.pause = function (id) {
    var item = this._byId(id);
    if (!item) throw new Error('Automatización no encontrada.');
    item.enabled = false;
    item.updatedAt = new Date(this._now()).toISOString();
    this._unschedule(item);
    item.nextRunAt = null;
    this.machine.log('info', 'Automatización pausada: ' + item.name);
    this.onChange();
    return item;
  };

  Automations.prototype.resume = function (id) {
    var item = this._byId(id);
    if (!item) throw new Error('Automatización no encontrada.');
    item.enabled = true;
    item.updatedAt = new Date(this._now()).toISOString();
    this.machine.log('info', 'Automatización reactivada: ' + item.name);
    this._schedule(item, this._now() + item.intervalMinutes * 60000);
    this.onChange();
    return item;
  };

  Automations.prototype.remove = function (id) {
    var item = this._byId(id);
    if (!item) throw new Error('Automatización no encontrada.');
    this._unschedule(item);
    this.items = this.items.filter(function (other) { return other.id !== id; });
    this.machine.log('info', 'Automatización eliminada: ' + item.name);
    this.onChange();
    return item;
  };

  Automations.prototype._schedule = function (item, nextRunMs) {
    this._unschedule(item);
    item.nextRunAt = new Date(nextRunMs).toISOString();
    var self = this;
    var delay = Math.max(0, nextRunMs - this._now());
    this._timers[item.id] = this._setTimeout(function () {
      delete self._timers[item.id];
      self._fire(item.id);
    }, delay);
  };

  Automations.prototype._unschedule = function (item) {
    if (this._timers[item.id] !== undefined) {
      this._clearTimeout(this._timers[item.id]);
      delete this._timers[item.id];
    }
  };

  // Parada total también para automatizaciones: desprograma todo sin
  // borrar ni cambiar el enabled de cada una; al reanudar, las activas
  // se reprograman desde ese momento.
  Automations.prototype.pauseAll = function () {
    var self = this;
    this.items.forEach(function (item) {
      self._unschedule(item);
      item.nextRunAt = null;
    });
    this.machine.log('error', 'Parada total: automatizaciones desprogramadas');
    this.onChange();
  };

  Automations.prototype.resumeAll = function () {
    var self = this;
    this.items.forEach(function (item) {
      if (item.enabled) {
        self._schedule(item, self._now() + item.intervalMinutes * 60000);
      }
    });
    this.machine.log('info', 'Automatizaciones reactivas reprogramadas');
    this.onChange();
  };

  Automations.prototype._fire = function (id) {
    var item = this._byId(id);
    if (!item || !item.enabled) return;
    var now = this._now();
    // Reprograma primero: el ritmo no depende de cuánto tarde la tarea.
    this._schedule(item, now + item.intervalMinutes * 60000);
    // Con la parada total activa, ninguna automatización dispara.
    if (this.machine.paused) {
      this.machine.log('info', 'Automatización ' + item.name +
        ': parada total activa, no se ejecuta');
      this.onChange();
      return;
    }
    // Sin solapar: si su ejecución anterior sigue en cola o corriendo,
    // esta vez se salta (ya quedó reprogramada la siguiente).
    var pending = item.pendingExecutionId && this.machine.executions.some(
      function (e) {
        return e.id === item.pendingExecutionId &&
          (e.status === 'queued' || e.status === 'running' ||
           e.status === 'awaiting-approval');
      });
    if (pending) {
      this.machine.log('info', 'Automatización ' + item.name +
        ': ejecución anterior aún pendiente, se salta esta vez');
      this.onChange();
      return;
    }
    var params = {};
    Object.keys(item.params || {}).forEach(function (key) {
      params[key] = item.params[key];
    });
    params.automationId = item.id;
    params.automationName = item.name;
    var execution = this.machine.enqueue(item.action, params, 'automatización');
    item.pendingExecutionId = execution.id;
    item.lastExecutionId = execution.id;
    item.lastRunAt = execution.createdAt;
    item.lastStatus = execution.status;
    item.updatedAt = new Date(now).toISOString();
    this.onChange();
  };

  Automations.prototype.snapshot = function () {
    return this.items.map(function (item) {
      var copy = {};
      Object.keys(item).forEach(function (key) { copy[key] = item[key]; });
      copy.pendingExecutionId = null; // no sobrevive a la recarga
      return copy;
    });
  };

  Automations.prototype.restore = function (items) {
    var self = this;
    this.items.forEach(function (item) { self._unschedule(item); });
    this.items = [];
    (items || []).forEach(function (raw) {
      var valid;
      try {
        valid = validateAutomation(self.machine, raw);
      } catch (e) { return; } // una guardada inválida no tumba el panel
      var item = {
        id: raw.id || uniqueId(),
        name: valid.name,
        action: valid.action,
        params: raw.params || {},
        intervalMinutes: valid.intervalMinutes,
        enabled: !!raw.enabled,
        createdAt: raw.createdAt || new Date(self._now()).toISOString(),
        updatedAt: raw.updatedAt || new Date(self._now()).toISOString(),
        nextRunAt: null,
        lastRunAt: raw.lastRunAt || null,
        lastFinishedAt: raw.lastFinishedAt || null,
        lastExecutionId: raw.lastExecutionId || null,
        lastStatus: raw.lastStatus || null,
        lastResult: raw.lastResult === undefined ? null : raw.lastResult,
        lastError: raw.lastError || null,
        pendingExecutionId: null
      };
      self.items.push(item);
      if (item.enabled) {
        var savedNext = raw.nextRunAt ? Date.parse(raw.nextRunAt) : NaN;
        // Si venció con el panel cerrado, corre una sola vez al abrir;
        // si aún no vence, respeta su hora guardada.
        var next = isNaN(savedNext) ? self._now() + item.intervalMinutes * 60000
          : Math.max(savedNext, self._now());
        self._schedule(item, next);
      }
    });
    this.onChange();
  };

  Automations.prototype.dispose = function () {
    var self = this;
    this.items.forEach(function (item) { self._unschedule(item); });
  };

  var api = {
    Machine: Machine,
    Automations: Automations,
    uniqueId: uniqueId,
    MIN_INTERVAL_MINUTES: MIN_INTERVAL_MINUTES,
    MAX_INTERVAL_MINUTES: MAX_INTERVAL_MINUTES
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.AionMachine = api;
  }
})(typeof window !== 'undefined' ? window : this);
