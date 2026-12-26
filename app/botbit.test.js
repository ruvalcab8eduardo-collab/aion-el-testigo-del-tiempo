'use strict';
const test = require('node:test');
const assert = require('node:assert');
const BotBit = require('./botbit.js');

test('autoreplicación acotada: la colonia nunca se desborda', () => {
  const semilla = BotBit.crearBot({ nombre: 'Aion', presupuesto: 999 });
  const todos = BotBit.colonia(semilla);
  assert.ok(todos.length <= BotBit.MAX_COPIAS + 1);
  assert.ok(todos.every(b => b.generacion <= BotBit.MAX_GENERACION));
});

test('parada total impide replicarse', () => {
  const bot = BotBit.crearBot({});
  assert.deepStrictEqual(BotBit.replicar(bot, { paradaTotal: true }), []);
});

test('autoreparación restaura estado corrupto desde la semilla', () => {
  const bot = BotBit.crearBot({});
  BotBit.trabajar(bot, 'ciclo sano');
  bot.estado.ciclos = 'corrupto';
  assert.strictEqual(BotBit.verificar(bot), false);
  const r = BotBit.reparar(bot);
  assert.strictEqual(r.reparado, true);
  assert.strictEqual(BotBit.verificar(bot), true);
});

test('guion del E-book se convierte en escenas y plan de video', () => {
  const escenas = BotBit.guionAEscenas(BotBit.GUION_EBOOK);
  assert.ok(escenas.length >= 5);
  const plan = BotBit.planVideo(BotBit.GUION_EBOOK);
  assert.strictEqual(plan.formato, 'mp4');
  assert.ok(plan.segundosTotales > 0);
  assert.strictEqual(plan.escenas[0].esfera, 'pasado');
});
