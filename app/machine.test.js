'use strict';
/* Pruebas de Machine sin dependencias: node --test app/machine.test.js */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Machine } = require('./machine.js');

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
