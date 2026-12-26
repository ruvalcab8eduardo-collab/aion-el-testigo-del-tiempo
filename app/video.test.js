'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Video = require('./video.js');

test('video largo: 16:9 con la continuidad completa', () => {
  const p = Video.plan('largo');
  assert.strictEqual(p.ancho, 1280);
  assert.strictEqual(p.alto, 720);
  assert.strictEqual(p.escenas.length, Video.ESCENAS.length);
  assert.ok(p.segundosTotales >= 60);
});

test('video corto: 9:16 vertical con gancho de la continuidad', () => {
  const p = Video.plan('corto');
  assert.strictEqual(p.ancho, 720);
  assert.strictEqual(p.alto, 1280);
  assert.strictEqual(p.escenas.length, 5);
  assert.strictEqual(p.escenas[0].id, 'cristal');
  assert.strictEqual(p.escenas[4].id, 'cierre');
});

test('banda sonora: pasado grave, presente medio, futuro agudo', () => {
  const pasado = Video.notasEscena({ esfera: 'pasado' })[0];
  const presente = Video.notasEscena({ esfera: 'presente' })[0];
  const futuro = Video.notasEscena({ esfera: 'futuro' })[0];
  assert.ok(pasado < presente && presente < futuro);
});

test('personajes reales de la continuidad en cada escena', () => {
  for (const e of Video.ESCENAS) {
    assert.ok(e.personajes.length >= 1, e.id);
    for (const id of e.personajes) assert.ok(Video.PERSONAJES[id], id);
  }
  const nombres = Object.values(Video.PERSONAJES).map(p => p.nombre);
  assert.ok(nombres.includes('Kael'));
  assert.ok(nombres.some(n => n.includes('Sigrid')));
  assert.ok(nombres.some(n => n.includes('Ixchel')));
  assert.ok(nombres.includes('El Olvido'));
});
