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
      if (execution.status !== 'success' && execution.status !== 'error') return;
      var item = self._byId(execution.params && execution.params.automationId);
      if (!item || item.lastExecutionId !== execution.id) return;
      item.lastStatus = execution.status;
      item.lastFinishedAt = execution.finishedAt;
      item.lastResult = execution.result;
      item.lastError = execution.error;
      item.pendingExecutionId = null;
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

  Automations.prototype._fire = function (id) {
    var item = this._byId(id);
    if (!item || !item.enabled) return;
    var now = this._now();
    // Reprograma primero: el ritmo no depende de cuánto tarde la tarea.
    this._schedule(item, now + item.intervalMinutes * 60000);
    // Sin solapar: si su ejecución anterior sigue en cola o corriendo,
    // esta vez se salta (ya quedó reprogramada la siguiente).
    var pending = item.pendingExecutionId && this.machine.executions.some(
      function (e) {
        return e.id === item.pendingExecutionId &&
          (e.status === 'queued' || e.status === 'running');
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
