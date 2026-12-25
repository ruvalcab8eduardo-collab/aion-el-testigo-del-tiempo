'use strict';
/* Pruebas de Machine sin dependencias: node --test app/machine.test.js */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Machine, Automations } = require('./machine.js');

function waitFor(machine, predicate) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('timeout esperando a Machine')), 5000);
    const check = () => {
      if (predicate()) { clearTimeout(timeout); resolve(); }
    };
    machine.on(check);
    check();
  });
}

test('una tarea pasa por queued -> running -> success y registra todos los campos', async () => {
  const machine = new Machine();
  const states = [];
  machine.on((event) => {
    if (event.type === 'execution') states.push(event.payload.status);
  });
  machine.register('sumar', (params) => params.a + params.b);

  const execution = machine.enqueue('sumar', { a: 2, b: 3 }, 'prueba');
  await waitFor(machine, () => execution.status === 'success' && machine.state === 'idle');

  assert.equal(execution.result, 5);
  assert.equal(execution.origin, 'prueba');
  assert.ok(execution.id && execution.id.length >= 8);
  assert.ok(execution.createdAt && execution.startedAt && execution.finishedAt);
  assert.equal(typeof execution.durationMs, 'number');
  assert.equal(execution.error, null);
  assert.deepEqual(
    execution.events.map((e) => e.type),
    ['queued', 'running', 'success']
  );
  assert.ok(states.includes('running') && states.includes('success'));
  assert.equal(machine.stats().success, 1);
});

test('un error simulado queda registrado y Machine vuelve a idle', async () => {
  const machine = new Machine();
  machine.register('fallar', () => { throw new Error('error simulado'); });

  const execution = machine.enqueue('fallar', {}, 'prueba');
  await waitFor(machine, () => execution.status === 'error' && machine.state === 'idle');

  assert.match(execution.error, /error simulado/);
  assert.equal(execution.result, null);
  assert.equal(typeof execution.durationMs, 'number');
  assert.ok(machine.logs.some((l) => l.level === 'error' && l.executionId === execution.id));
  assert.equal(machine.stats().error, 1);
});

test('una acción no registrada termina en error sin tumbar la cola', async () => {
  const machine = new Machine();
  machine.register('ok', () => 'listo');

  const bad = machine.enqueue('no-existe', {}, 'prueba');
  const good = machine.enqueue('ok', {}, 'prueba');
  await waitFor(machine, () => good.status === 'success' && machine.state === 'idle');

  assert.equal(bad.status, 'error');
  assert.match(bad.error, /no registrada/);
  assert.equal(good.result, 'listo');
  assert.notEqual(bad.id, good.id);
});

test('restore marca como error lo que quedó queued/running al recargar', () => {
  const machine = new Machine();
  machine.restore({
    executions: [{ id: 'x', action: 'sumar', params: {}, status: 'running', events: [] }],
    logs: []
  });
  assert.equal(machine.executions[0].status, 'error');
  assert.match(machine.executions[0].error, /Interrumpida/);
});

/* --- Automatizaciones: reloj y timers falsos, sin esperar de verdad --- */
function fakeClock(startMs) {
  let now = startMs;
  let seq = 0;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout: (fn, ms) => {
      seq += 1;
      timers.set(seq, { fn, at: now + ms });
      return seq;
    },
    clearTimeout: (id) => { timers.delete(id); },
    advance: (ms) => {
      const target = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) {
          if (t.at <= target && (!next || t.at < next.t.at)) next = { id, t };
        }
        if (!next) break;
        timers.delete(next.id);
        now = next.t.at;
        next.t.fn();
      }
      now = target;
    },
    pending: () => timers.size
  };
}

function automationSetup() {
  const clock = fakeClock(Date.parse('2026-12-25T14:00:00.000Z'));
  const machine = new Machine();
  let runs = 0;
  machine.register('contar', () => { runs += 1; return { runs }; });
  const automations = new Automations(machine, {
    now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout
  });
  return { clock, machine, automations, runs: () => runs };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('automatización programada dispara a su intervalo con origen automatización', async () => {
  const { clock, machine, automations, runs } = automationSetup();
  const item = automations.create({
    name: 'Contar seguido', action: 'contar', intervalMinutes: 5
  });
  assert.equal(item.nextRunAt, '2026-12-25T14:05:00.000Z');

  clock.advance(4 * 60000);
  assert.equal(runs(), 0);
  clock.advance(60000);
  await tick();
  assert.equal(runs(), 1);
  const execution = machine.executions[0];
  assert.equal(execution.origin, 'automatización');
  assert.equal(execution.params.automationId, item.id);
  assert.equal(execution.status, 'success');
  assert.equal(item.lastStatus, 'success');
  assert.deepEqual(item.lastResult, { runs: 1 });
  assert.equal(item.nextRunAt, '2026-12-25T14:10:00.000Z');

  clock.advance(5 * 60000);
  await tick();
  assert.equal(runs(), 2);
  automations.dispose();
});

test('pausar detiene los disparos y reactivar reprograma desde ahora', async () => {
  const { clock, automations, runs } = automationSetup();
  const item = automations.create({
    name: 'Pausable', action: 'contar', intervalMinutes: 5
  });
  automations.pause(item.id);
  assert.equal(item.enabled, false);
  assert.equal(item.nextRunAt, null);
  clock.advance(30 * 60000);
  await tick();
  assert.equal(runs(), 0);

  automations.resume(item.id);
  assert.equal(item.enabled, true);
  assert.equal(item.nextRunAt, '2026-12-25T14:35:00.000Z');
  clock.advance(5 * 60000);
  await tick();
  assert.equal(runs(), 1);
  automations.dispose();
});

test('no se solapa: si la ejecución anterior sigue pendiente, se salta', async () => {
  const clock = fakeClock(Date.parse('2026-12-25T14:00:00.000Z'));
  const machine = new Machine();
  let release;
  machine.register('lenta', () => new Promise((resolve) => { release = resolve; }));
  const automations = new Automations(machine, {
    now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout
  });
  automations.create({ name: 'Lenta', action: 'lenta', intervalMinutes: 1 });

  clock.advance(60000); // dispara, queda running
  assert.equal(machine.executions.length, 1);
  clock.advance(60000); // vence otra vez, pero sigue pendiente: se salta
  clock.advance(60000); // y otra: sigue sin encolar duplicados
  assert.equal(machine.executions.length, 1);
  assert.ok(machine.logs.some((l) => /se salta/.test(l.message)));

  release('listo');
  await tick();
  clock.advance(60000); // ya libre: vuelve a ejecutar
  assert.equal(machine.executions.length, 2);
  automations.dispose();
});

test('persistencia: snapshot/restauración reprograma activas y respeta pausadas', async () => {
  const { clock, automations, runs } = automationSetup();
  const active = automations.create({
    name: 'Activa', action: 'contar', intervalMinutes: 10
  });
  const paused = automations.create({
    name: 'Pausada', action: 'contar', intervalMinutes: 10, enabled: false
  });
  clock.advance(10 * 60000);
  await tick();
  assert.equal(runs(), 1);
  const saved = JSON.parse(JSON.stringify(automations.snapshot()));
  automations.dispose();

  // "Recarga" 3 minutos después: la activa vence a su hora guardada.
  const clock2 = fakeClock(Date.parse('2026-12-25T14:13:00.000Z'));
  const machine2 = new Machine();
  let runs2 = 0;
  machine2.register('contar', () => { runs2 += 1; return runs2; });
  const restored = new Automations(machine2, {
    now: clock2.now, setTimeout: clock2.setTimeout, clearTimeout: clock2.clearTimeout
  });
  restored.restore(saved);
  const restoredActive = restored.list().find((a) => a.id === active.id);
  const restoredPaused = restored.list().find((a) => a.id === paused.id);
  assert.equal(restoredActive.nextRunAt, '2026-12-25T14:20:00.000Z');
  assert.equal(restoredActive.lastStatus, 'success');
  assert.equal(restoredPaused.enabled, false);
  assert.equal(restoredPaused.nextRunAt, null);

  clock2.advance(7 * 60000);
  await tick();
  assert.equal(runs2, 1);
  restored.dispose();
});

test('restaurar una automatización vencida la corre una sola vez al abrir', async () => {
  const clock = fakeClock(Date.parse('2026-12-25T15:00:00.000Z'));
  const machine = new Machine();
  let runs = 0;
  machine.register('contar', () => { runs += 1; return runs; });
  const automations = new Automations(machine, {
    now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout
  });
  automations.restore([{
    id: 'vencida', name: 'Vencida', action: 'contar', params: {},
    intervalMinutes: 5, enabled: true, nextRunAt: '2026-12-25T14:00:00.000Z'
  }]);
  clock.advance(0);
  await tick();
  assert.equal(runs, 1);
  assert.equal(automations.list()[0].nextRunAt, '2026-12-25T15:05:00.000Z');
  automations.dispose();
});

test('crear/editar/eliminar valida datos y deja eventos en logs', () => {
  const { clock, machine, automations } = automationSetup();
  assert.throws(
    () => automations.create({ name: '', action: 'contar', intervalMinutes: 5 }),
    /nombre/);
  assert.throws(
    () => automations.create({ name: 'X', action: 'no-existe', intervalMinutes: 5 }),
    /no registrada/);
  assert.throws(
    () => automations.create({ name: 'X', action: 'contar', intervalMinutes: 0 }),
    /intervalo/);

  const item = automations.create({
    name: 'Editable', action: 'contar', intervalMinutes: 5
  });
  automations.update(item.id, { name: 'Editada', intervalMinutes: 15 });
  assert.equal(item.name, 'Editada');
  assert.equal(item.nextRunAt, '2026-12-25T14:15:00.000Z');
  automations.remove(item.id);
  assert.equal(automations.list().length, 0);
  assert.equal(clock.pending(), 0);
  for (const word of ['creada', 'editada', 'eliminada']) {
    assert.ok(machine.logs.some((l) => l.message.includes(word)), word);
  }
});

/* --- Protocolo de límites --- */

test('parada total cancela la cola y nada nuevo arranca hasta reanudar', async () => {
  const machine = new Machine();
  let release;
  let runs = 0;
  machine.register('lenta', () => new Promise((resolve) => { release = resolve; }));
  machine.register('contar', () => { runs += 1; return runs; });

  const running = machine.enqueue('lenta', {}, 'prueba');
  const queued = machine.enqueue('contar', {}, 'prueba');
  assert.equal(running.status, 'running');
  assert.equal(queued.status, 'queued');

  const cancelled = machine.emergencyStop('prueba');
  assert.equal(cancelled, 1);
  assert.equal(queued.status, 'cancelled');
  assert.equal(machine.paused, true);
  assert.ok(machine.audit.some((a) => a.type === 'stop'));

  const during = machine.enqueue('contar', {}, 'prueba');
  release('listo');
  await waitFor(machine, () => running.status === 'success');
  await tick();
  assert.equal(runs, 0); // encolada durante la parada: no arrancó
  assert.equal(during.status, 'queued');
  assert.equal(machine.state, 'paused');

  machine.resumeAll();
  await waitFor(machine, () => during.status === 'success' && machine.state === 'idle');
  assert.equal(runs, 1);
  assert.ok(machine.audit.some((a) => a.type === 'resume'));
});

test('acción sensible espera aprobación humana: aprobar la ejecuta', async () => {
  const machine = new Machine();
  let runs = 0;
  machine.register('publicar', () => { runs += 1; return 'ok'; },
    { sensitive: true, objective: 'Publicar algo' });

  const execution = machine.enqueue('publicar', {}, 'automatización');
  await tick();
  assert.equal(execution.status, 'awaiting-approval');
  assert.equal(runs, 0);
  assert.equal(machine.limits().pendingApprovals, 1);
  assert.ok(machine.audit.some((a) => a.type === 'approval-requested'));

  machine.approve(execution.id);
  await waitFor(machine, () => execution.status === 'success');
  assert.equal(runs, 1);
  assert.ok(machine.audit.some((a) => a.type === 'approved'));
  assert.throws(() => machine.approve(execution.id), /aprobación pendiente/);
});

test('acción sensible rechazada nunca corre y queda auditada', async () => {
  const machine = new Machine();
  let runs = 0;
  machine.register('publicar', () => { runs += 1; }, { sensitive: true });

  const execution = machine.enqueue('publicar', {}, 'panel');
  machine.reject(execution.id);
  await tick();
  assert.equal(execution.status, 'rejected');
  assert.equal(runs, 0);
  assert.equal(machine.stats().rejected, 1);
  assert.ok(machine.audit.some((a) => a.type === 'rejected'));
});

test('objetivo fuera de la lista permitida queda bloqueado', async () => {
  const machine = new Machine();
  let runs = 0;
  machine.register('permitida', () => { runs += 1; return 'ok'; },
    { objective: 'Objetivo permitido' });
  machine.register('otra', () => { runs += 10; });
  machine.setAllowedActions(['permitida']);

  const blocked = machine.enqueue('otra', {}, 'prueba');
  const allowed = machine.enqueue('permitida', {}, 'prueba');
  await waitFor(machine, () => allowed.status === 'success');
  assert.equal(blocked.status, 'blocked');
  assert.match(blocked.error, /no permitido/);
  assert.equal(runs, 1);
  assert.ok(machine.audit.some((a) => a.type === 'blocked'));
  const objectives = machine.limits().objectives;
  assert.equal(objectives.find((o) => o.action === 'otra').allowed, false);
  assert.equal(objectives.find((o) => o.action === 'permitida').objective,
    'Objetivo permitido');
});

test('automatizaciones: parada total desprograma y reanudar reprograma', async () => {
  const { clock, machine, automations, runs } = automationSetup();
  automations.create({ name: 'Vigilada', action: 'contar', intervalMinutes: 5 });

  machine.emergencyStop('prueba');
  automations.pauseAll();
  assert.equal(clock.pending(), 0);
  clock.advance(30 * 60000);
  await tick();
  assert.equal(runs(), 0);

  machine.resumeAll();
  automations.resumeAll();
  clock.advance(5 * 60000);
  await tick();
  assert.equal(runs(), 1);
  automations.dispose();
});

test('automatización sensible no se solapa mientras espera aprobación', async () => {
  const clock = fakeClock(Date.parse('2026-12-25T14:00:00.000Z'));
  const machine = new Machine();
  let runs = 0;
  machine.register('publicar', () => { runs += 1; }, { sensitive: true });
  const automations = new Automations(machine, {
    now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout
  });
  const item = automations.create({
    name: 'Publicar seguido', action: 'publicar', intervalMinutes: 1
  });

  clock.advance(60000);
  await tick();
  assert.equal(machine.executions.length, 1);
  assert.equal(machine.executions[0].status, 'awaiting-approval');
  assert.equal(item.lastStatus, 'awaiting-approval');
  clock.advance(3 * 60000); // vence más veces: no acumula solicitudes
  await tick();
  assert.equal(machine.executions.length, 1);
  assert.equal(runs, 0);

  machine.approve(machine.executions[0].id);
  await tick();
  assert.equal(runs, 1);
  assert.equal(item.lastStatus, 'success');
  automations.dispose();
});

test('protocolo persiste: parada, auditoría y aprobación sobreviven a recarga', async () => {
  const machine = new Machine();
  machine.register('publicar', () => 'ok', { sensitive: true });
  const pending = machine.enqueue('publicar', {}, 'panel');
  machine.emergencyStop('antes de recargar');
  const saved = JSON.parse(JSON.stringify(machine.snapshot()));

  const restored = new Machine();
  let runs = 0;
  restored.register('publicar', () => { runs += 1; return 'ok'; },
    { sensitive: true });
  restored.restore(saved);
  assert.equal(restored.paused, true);
  assert.equal(restored.state, 'paused');
  assert.ok(restored.audit.some((a) => a.type === 'stop'));
  const restoredPending = restored.executions.find((e) => e.id === pending.id);
  assert.equal(restoredPending.status, 'awaiting-approval');

  restored.approve(pending.id); // aprobada, pero la parada sigue activa
  await tick();
  assert.equal(runs, 0);
  restored.resumeAll();
  await waitFor(restored, () => restoredPending.status === 'success');
  assert.equal(runs, 1);

  restored.clearHistory();
  assert.ok(restored.audit.length > 0); // la auditoría no se borra
});

/* --- Automatización de permisos --- */

test('regla auto aprueba sola una acción segura y lo audita con la regla', async () => {
  const machine = new Machine();
  let runs = 0;
  machine.register('contar', () => { runs += 1; return runs; });
  const rule = machine.setPermissionRule({ action: 'contar', mode: 'auto' });
  const execution = machine.enqueue('contar', {}, 'automatización');
  await waitFor(machine, () => execution.status === 'success');
  assert.equal(runs, 1);
  assert.ok(machine.audit.some((a) =>
    a.type === 'permission-auto' && a.detail.includes(rule.id) &&
    a.executionId === execution.id));
});

test('regla ask escala a humano y regla block bloquea, ambas auditadas', async () => {
  const machine = new Machine();
  let runs = 0;
  machine.register('contar', () => { runs += 1; return runs; });
  machine.setPermissionRule({ action: 'contar', mode: 'ask' });
  const asked = machine.enqueue('contar', {}, 'prueba');
  assert.equal(asked.status, 'awaiting-approval');
  assert.ok(machine.audit.some((a) => a.type === 'permission-ask'));
  machine.reject(asked.id);

  machine.setPermissionRule({ action: 'contar', mode: 'block' });
  const blocked = machine.enqueue('contar', {}, 'prueba');
  assert.equal(blocked.status, 'blocked');
  assert.equal(runs, 0);
  assert.ok(machine.audit.some((a) => a.type === 'permission-blocked'));
});

test('lo sensible nunca se auto-aprueba por defecto: sin confirmación la regla se rechaza', async () => {
  const machine = new Machine();
  let runs = 0;
  machine.register('publicar', () => { runs += 1; return 'ok'; }, { sensitive: true });
  assert.throws(
    () => machine.setPermissionRule({ action: 'publicar', mode: 'auto' }),
    /confirmación humana explícita/);
  assert.throws(
    () => machine.setPermissionRule(
      { action: 'publicar', mode: 'auto', confirmSensitive: true }),
    /exige expiración/);
  // Comodín auto tampoco auto-aprueba lo sensible: escala a humano.
  machine.setPermissionRule({ action: '*', mode: 'auto' });
  const execution = machine.enqueue('publicar', {}, 'prueba');
  assert.equal(execution.status, 'awaiting-approval');
  await tick();
  assert.equal(runs, 0);
});

test('auto-aprobación sensible solo con confirmación explícita y vigencia', async () => {
  const machine = new Machine();
  let runs = 0;
  machine.register('publicar', () => { runs += 1; return 'ok'; }, { sensitive: true });
  machine.setPermissionRule({
    action: 'publicar', mode: 'auto', confirmSensitive: true, ttlMinutes: 60
  });
  const execution = machine.enqueue('publicar', {}, 'prueba');
  await waitFor(machine, () => execution.status === 'success');
  assert.equal(runs, 1);
  assert.ok(machine.audit.some((a) => a.type === 'permission-auto'));
});

test('una regla vencida deja de aplicar y su vencimiento queda auditado', async () => {
  const machine = new Machine();
  let runs = 0;
  machine.register('contar', () => { runs += 1; return runs; });
  machine.setPermissionRule({
    action: 'contar', mode: 'block',
    expiresAt: new Date(Date.now() - 1000).toISOString()
  });
  const execution = machine.enqueue('contar', {}, 'prueba');
  await waitFor(machine, () => execution.status === 'success');
  assert.equal(runs, 1);
  assert.ok(machine.audit.some((a) => a.type === 'rule-expired'));
  assert.equal(machine.listPermissionRules().length, 0);
});

test('la parada total está por encima de la automatización de permisos', async () => {
  const machine = new Machine();
  let runs = 0;
  machine.register('publicar', () => { runs += 1; return 'ok'; }, { sensitive: true });
  machine.register('contar', () => { runs += 1; return runs; });
  machine.setPermissionRule({
    action: 'publicar', mode: 'auto', confirmSensitive: true, ttlMinutes: 60
  });
  machine.setPermissionRule({ action: 'contar', mode: 'auto' });
  machine.emergencyStop('prueba');
  const sensitive = machine.enqueue('publicar', {}, 'prueba');
  const safe = machine.enqueue('contar', {}, 'prueba');
  await tick();
  assert.equal(runs, 0); // nada se auto-aprobó ni arrancó bajo parada
  assert.equal(sensitive.status, 'awaiting-approval');
  assert.equal(safe.status, 'queued');

  machine.resumeAll(); // al reanudar, la regla vigente decide
  await waitFor(machine, () =>
    sensitive.status === 'success' && safe.status === 'success');
  assert.equal(runs, 2);
});

test('las reglas de permisos persisten en snapshot y se restauran', async () => {
  const machine = new Machine();
  machine.register('contar', () => 1);
  const rule = machine.setPermissionRule(
    { action: 'contar', mode: 'ask', ttlMinutes: 120 });
  const saved = JSON.parse(JSON.stringify(machine.snapshot()));

  const restored = new Machine();
  restored.register('contar', () => 1);
  restored.restore(saved);
  const rules = restored.listPermissionRules();
  assert.equal(rules.length, 1);
  assert.equal(rules[0].id, rule.id);
  assert.equal(rules[0].mode, 'ask');
  assert.equal(rules[0].expired, false);
  const execution = restored.enqueue('contar', {}, 'prueba');
  assert.equal(execution.status, 'awaiting-approval');
});
