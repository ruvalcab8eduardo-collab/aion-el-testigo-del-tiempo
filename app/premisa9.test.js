/* Pruebas de Premisa 9: node --test app/premisa9.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Machine, Automations } = require('./machine.js');
const { PREMISAS, parse, Premisa9, ringSvg } = require('./premisa9.js');

function tick() { return new Promise((resolve) => setImmediate(resolve)); }
async function waitFor(fn) {
  for (let i = 0; i < 200; i += 1) {
    if (fn()) return;
    await tick();
  }
  throw new Error('waitFor: condición no cumplida');
}

function setup() {
  const machine = new Machine();
  const runs = { contar: 0, publicar: 0 };
  machine.register('contar', () => { runs.contar += 1; return runs.contar; });
  machine.register('publicar', () => { runs.publicar += 1; return 'ok'; },
    { sensitive: true });
  const automations = new Automations(machine);
  const p9 = new Premisa9(machine, automations);
  return { machine, automations, p9, runs };
}

test('hay exactamente 9 premisas documentadas', () => {
  assert.equal(PREMISAS.length, 9);
  assert.deepEqual(PREMISAS.map((p) => p.palabra), [
    'OBSERVAR', 'PASADO', 'PRESENTE', 'FUTURO', 'EJECUTAR',
    'AUTOMATIZAR', 'PERMITIR', 'LIMITAR', 'EVOLUCIONAR'
  ]);
  PREMISAS.forEach((p) => assert.ok(p.significado && p.glifo));
});

test('análisis válido: marcos, ejecutar, comentarios y acentos', () => {
  const parsed = parse('# vuelta\nPASADO\nOBSERVAR pasado\n' +
    'ejecutar contar\nAUTOMATIZAR contar CADA 30\nEVOLUCIONAR crecer');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.statements.length, 5);
  assert.equal(parsed.statements[2].premisa, 'EJECUTAR');
});

test('análisis inválido: premisa desconocida y sintaxis rota', () => {
  const parsed = parse('VOLAR contar\nEJECUTAR\nAUTOMATIZAR contar 30\n' +
    'PERMITIR contar QUIZAS');
  assert.equal(parsed.ok, false);
  assert.equal(parsed.errors.length, 4);
  assert.equal(parse('').ok, false);
});

test('ejecución segura a través de Machine, auditada paso a paso', async () => {
  const { machine, p9, runs } = setup();
  const result = p9.run('OBSERVAR estado\nEJECUTAR contar\nOBSERVAR pasado');
  assert.equal(result.ok, true);
  assert.equal(result.steps.length, 3);
  await waitFor(() => runs.contar === 1);
  const execution = machine.executions[0];
  assert.equal(execution.origin, 'premisa-9');
  assert.equal(execution.status, 'success');
  assert.ok(machine.audit.filter((a) => a.type === 'premisa9-step').length >= 3);
});

test('programa inválido no ejecuta nada', async () => {
  const { p9, runs } = setup();
  const result = p9.run('EJECUTAR contar\nINVENTAR algo');
  assert.equal(result.ok, false);
  await tick();
  assert.equal(runs.contar, 0);
});

test('lo sensible no corre sin aprobación humana', async () => {
  const { machine, p9, runs } = setup();
  const result = p9.run('EJECUTAR publicar');
  assert.equal(result.ok, true);
  await tick();
  assert.equal(runs.publicar, 0);
  assert.equal(machine.executions[0].status, 'awaiting-approval');
  machine.approve(machine.executions[0].id);
  await waitFor(() => runs.publicar === 1);
});

test('PERMITIR que amplía permisos no se aplica solo; un humano aprueba', async () => {
  const { machine, p9, runs } = setup();
  const result = p9.run('PERMITIR publicar AUTO DURANTE 60');
  assert.equal(result.ok, true);
  assert.equal(p9.proposals.length, 1);
  assert.equal(p9.proposals[0].status, 'pending');
  // Sin aprobación, publicar sigue pidiendo humano.
  p9.run('EJECUTAR publicar');
  await tick();
  assert.equal(runs.publicar, 0);
  assert.equal(machine.executions[0].status, 'awaiting-approval');
  machine.reject(machine.executions[0].id);

  p9.approveProposal(p9.proposals[0].id);
  assert.equal(p9.proposals[0].status, 'approved');
  p9.run('EJECUTAR publicar');
  await waitFor(() => runs.publicar === 1);
  assert.ok(machine.audit.some((a) => a.type === 'premisa9-approved'));
});

test('LIMITAR restringe de inmediato y LIMITAR TODO para todo', async () => {
  const { machine, p9, runs } = setup();
  p9.run('LIMITAR contar');
  p9.run('EJECUTAR contar');
  await tick();
  assert.equal(runs.contar, 0);
  assert.equal(machine.executions[0].status, 'blocked');

  const { machine: m2, p9: p92, runs: runs2 } = setup();
  p92.run('LIMITAR TODO\nEJECUTAR contar\nAUTOMATIZAR contar CADA 5');
  await tick();
  assert.equal(m2.paused, true);
  assert.equal(runs2.contar, 0);
  assert.equal(m2.executions[0].status, 'queued'); // no arranca bajo parada
});

test('parada total previa: Premisa 9 no arranca ni programa nada', async () => {
  const { machine, automations, p9, runs } = setup();
  machine.emergencyStop('prueba');
  const result = p9.run('EJECUTAR contar\nAUTOMATIZAR contar CADA 5');
  await tick();
  assert.equal(runs.contar, 0);
  assert.equal(automations.list().length, 0);
  assert.match(result.steps[1].result, /Parada total/);
});

test('EVOLUCIONAR propone y no se auto-aplica', () => {
  const { machine, p9 } = setup();
  const rulesBefore = machine.listPermissionRules().length;
  const result = p9.run('EVOLUCIONAR una décima premisa para soñar');
  assert.equal(result.ok, true);
  assert.equal(p9.proposals.length, 1);
  assert.equal(p9.proposals[0].kind, 'evolution');
  assert.equal(p9.proposals[0].status, 'pending');
  assert.equal(machine.listPermissionRules().length, rulesBefore);
  p9.rejectProposal(p9.proposals[0].id);
  assert.equal(p9.proposals[0].status, 'rejected');
  assert.ok(machine.audit.some((a) => a.type === 'premisa9-proposal'));
});

test('AUTOMATIZAR crea la automatización en el futuro del bloque', () => {
  const { automations, p9 } = setup();
  const result = p9.run('AUTOMATIZAR contar CADA 45\nOBSERVAR futuro');
  assert.equal(result.ok, true);
  assert.equal(automations.list().length, 1);
  assert.equal(automations.list()[0].intervalMinutes, 45);
  assert.ok(automations.list()[0].nextRunAt);
  assert.match(result.steps[1].result, /Futuro: 1 automatizaciones/);
  automations.dispose();
});

test('el anillo SVG muestra las 9 premisas y marca las usadas', () => {
  const svg = ringSvg('EJECUTAR contar\nOBSERVAR estado');
  PREMISAS.forEach((p) => assert.ok(svg.includes(p.palabra)));
  assert.ok(svg.includes('#ffcc00'));
});
