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
    this.state = 'idle'; // idle | running
    this.actions = {}; // nombre -> function(params, ctx) => resultado o Promise
    this.queue = []; // ejecuciones en espera (status: queued)
    this.executions = []; // historial completo, la más reciente primero
    this.logs = []; // eventos globales, el más reciente primero
    this.listeners = [];
    this.maxHistory = options.maxHistory || 50;
    this._processing = false;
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

  Machine.prototype.register = function (name, handler) {
    if (!name || typeof handler !== 'function') {
      throw new Error('register(nombre, función) requiere un nombre y una función.');
    }
    this.actions[name] = handler;
    return this;
  };

  Machine.prototype.availableActions = function () {
    return Object.keys(this.actions).sort();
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
      status: 'queued', // queued | running | success | error
      origin: origin || 'panel',
      createdAt: nowIso(),
      startedAt: null,
      finishedAt: null,
      durationMs: null,
      result: null,
      error: null,
      events: []
    };
    this._record(execution, 'queued', 'Ejecución encolada: ' + execution.action);
    this.executions.unshift(execution);
    if (this.executions.length > this.maxHistory) this.executions.length = this.maxHistory;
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
    var stats = { queued: 0, running: 0, success: 0, error: 0, total: this.executions.length };
    this.executions.forEach(function (e) {
      if (Object.prototype.hasOwnProperty.call(stats, e.status)) stats[e.status] += 1;
    });
    return stats;
  };

  Machine.prototype.clearHistory = function () {
    // No borra lo que está en cola o ejecutándose.
    this.executions = this.executions.filter(function (e) {
      return e.status === 'queued' || e.status === 'running';
    });
    this.logs = [];
    this.log('info', 'Historial limpiado desde el panel');
    this._emit('history-cleared', null);
  };

  Machine.prototype.snapshot = function () {
    return {
      executions: this.executions,
      logs: this.logs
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
    this._emit('restored', null);
  };

  var api = { Machine: Machine, uniqueId: uniqueId };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.AionMachine = api;
  }
})(typeof window !== 'undefined' ? window : this);
