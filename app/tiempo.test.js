'use strict';
const test = require('node:test');
const assert = require('node:assert');
const tiempo = require('./tiempo.js');
const { Machine, Automations } = require('./machine.js');
const { Premisa9, parse } = require('./premisa9.js');

const MIN = 60000;

test('capa lineal: duración, transcurrido, restante y progreso', () => {
  const capa = tiempo.lineal(0, 60 * MIN, 15 * MIN);
  assert.strictEqual(capa.duracionMs, 60 * MIN);
  assert.strictEqual(capa.transcurridoMs, 15 * MIN);
  assert.strictEqual(capa.restanteMs, 45 * MIN);
  assert.strictEqual(capa.progreso, 0.25);
  assert.strictEqual(capa.estado, 'durante');
  assert.strictEqual(tiempo.lineal(0, 60 * MIN, -1).estado, 'antes');
  assert.strictEqual(tiempo.lineal(0, 60 * MIN, 61 * MIN).estado, 'despues');
  assert.throws(() => tiempo.lineal(10, 10, 10));
});

test('capa circular: fase y ciclo se repiten cada periodo', () => {
  const a = tiempo.circular(15, 5 * MIN, 0);
  const b = tiempo.circular(15, 20 * MIN, 0);
  assert.strictEqual(Math.round(a.faseGrados), 120);
  assert.strictEqual(Math.round(b.faseGrados), 120);
  assert.strictEqual(a.ciclo, 0);
  assert.strictEqual(b.ciclo, 1);
});

test('capa cruzada: misma fase, distinta altura en la hélice', () => {
  const a = tiempo.cruzado(60, 15, 5 * MIN, 0);
  const b = tiempo.cruzado(60, 15, 20 * MIN, 0);
  assert.strictEqual(Math.round(a.punto.anguloGrados),
    Math.round(b.punto.anguloGrados));
  assert.ok(b.punto.altura > a.punto.altura);
  assert.strictEqual(b.punto.vuelta, 1);
  assert.strictEqual(a.vueltasTotales, 4);
});

test('bucle temporal acotado: se cierra solo y nunca es infinito', () => {
  const bucle = tiempo.crearBucle({ accion: 'contar-capitulos', cadaMin: 60, veces: 3, ahoraMs: 0 });
  tiempo.registrarVuelta(bucle, 60 * MIN);
  tiempo.registrarVuelta(bucle, 120 * MIN);
  assert.strictEqual(bucle.estado, 'activo');
  tiempo.registrarVuelta(bucle, 180 * MIN);
  assert.strictEqual(bucle.estado, 'completado');
  assert.strictEqual(bucle.proximaVueltaEn, null);
  assert.throws(() => tiempo.crearBucle({ accion: 'x', cadaMin: 1, veces: 0 }));
  assert.throws(() => tiempo.crearBucle({ accion: 'x', cadaMin: 1, veces: 101 }));
  assert.throws(() => tiempo.crearBucle({ accion: 'x', cadaMin: 1 }));
});

test('svg cruzado dibuja la hélice con el punto actual', () => {
  const svg = tiempo.svgCruzado(60, 15, 260, 30 * MIN, 0);
  assert.match(svg, /<svg/);
  assert.match(svg, /polyline/);
  assert.match(svg, /4 vueltas/);
});

function sistema() {
  const machine = new Machine();
  machine.register('revisar-estado', () => 'ok');
  machine.register('contar-capitulos', () => '27');
  const automations = new Automations(machine);
  return { machine, automations, p9: new Premisa9(machine, automations) };
}

test('Premisa 9 observa las capas lineal, circular y cruzada', () => {
  const { p9 } = sistema();
  const r = p9.run('OBSERVAR lineal\nOBSERVAR circular\nOBSERVAR cruzado');
  assert.strictEqual(r.ok, true);
  assert.match(r.steps[0].result, /Capa lineal/);
  assert.match(r.steps[1].result, /Capa circular/);
  assert.match(r.steps[2].result, /hélice/);
});

test('Premisa 9 crea bucles con VECES y los observa', () => {
  const { automations, p9 } = sistema();
  const r = p9.run('AUTOMATIZAR contar-capitulos CADA 60 VECES 3\nOBSERVAR bucles');
  assert.strictEqual(r.ok, true);
  assert.match(r.steps[0].result, /Bucle temporal acotado: 3 vueltas/);
  assert.strictEqual(p9.bucles.length, 1);
  assert.match(r.steps[1].result, /1 activos/);
  assert.strictEqual(parse('AUTOMATIZAR contar-capitulos CADA 60 VECES 999').ok, false);
  automations.pauseAll();
});

test('Premisa 9 EJECUTAR DURANTE registra la capa lineal', async () => {
  const { machine, p9 } = sistema();
  const r = p9.run('EJECUTAR revisar-estado DURANTE 30');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.steps[0].duracionMin, 30);
  assert.match(r.steps[0].result, /capa lineal/);
  await new Promise((r) => setImmediate(r));
  assert.strictEqual(machine.executions[0].status, 'success');
});

test('bucle vivo: cada vuelta cuenta y al completar pausa su automatización', async () => {
  const { machine, automations, p9 } = sistema();
  p9.run('AUTOMATIZAR contar-capitulos CADA 60 VECES 2');
  const bucle = p9.bucles[0];
  const item = automations.list()[0];
  assert.strictEqual(bucle.automationId, item.id);
  automations._fire(item.id);
  await new Promise((r) => setImmediate(r));
  assert.strictEqual(bucle.vueltasHechas, 1);
  assert.strictEqual(bucle.estado, 'activo');
  automations._fire(item.id);
  await new Promise((r) => setImmediate(r));
  assert.strictEqual(bucle.vueltasHechas, 2);
  assert.strictEqual(bucle.estado, 'completado');
  assert.strictEqual(automations.list()[0].enabled, false);
  automations.pauseAll();
});

test('cancelar un bucle pausa su automatización', () => {
  const { automations, p9 } = sistema();
  p9.run('AUTOMATIZAR contar-capitulos CADA 60 VECES 5');
  p9.cancelarBucle(p9.bucles[0].id);
  assert.strictEqual(p9.bucles[0].estado, 'cancelado');
  assert.strictEqual(automations.list()[0].enabled, false);
  automations.pauseAll();
});
