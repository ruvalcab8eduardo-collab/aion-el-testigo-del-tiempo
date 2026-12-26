'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Adaptadores = require('./adaptadores.js');
const Video = require('./video.js');
const Atomos = require('./atomos.js');
const Ondas = require('./ondas.js');
const BotBit = require('./botbit.js');

test('escena → activo reciclable', () => {
  const activo = Adaptadores.escenaAActivo(Video.ESCENAS[0]);
  assert.strictEqual(activo.tipo, 'escena');
  assert.ok(activo.nombre.includes('cristal'));
});

test('plan de video → programa Premisa 9 ejecutable', () => {
  const programa = Adaptadores.planAPremisa9(Video.plan('corto'));
  assert.ok(programa.includes('EJECUTAR generar-video-corto'));
});

test('plan de video → tokens AION', () => {
  const tokens = Adaptadores.planATokens(Atomos, Video, Video.plan('largo'), 9);
  assert.strictEqual(tokens.length, 12);
  assert.ok(tokens[0].startsWith('AION-'));
});

test('guion → escenas y Premisa 9 ↔ Ondas', () => {
  const escenas = Adaptadores.guionAEscenas(BotBit, BotBit.GUION_EBOOK);
  assert.ok(escenas.length >= 1);
  const ondas = Adaptadores.premisa9AOndas(Ondas, 'OBSERVAR estado');
  assert.ok(ondas.length >= 1);
  const vuelta = Adaptadores.ondasAPremisa9(Ondas, ondas);
  assert.ok(vuelta.includes('OBSERVAR'));
});

test('acción de ChatIA → acción de Machine', () => {
  assert.strictEqual(
    Adaptadores.accionChatiaAMachine('generar-video-largo'),
    'generar-video-largo');
  assert.strictEqual(Adaptadores.accionChatiaAMachine('tokens'), null);
});
