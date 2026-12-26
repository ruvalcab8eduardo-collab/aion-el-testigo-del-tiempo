'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Capas = require('./capas.js');
const Atomos = require('./atomos.js');
const Video = require('./video.js');

test('video en capas con token independiente por escena', () => {
  const plan = Capas.planCapas(Atomos, Video, 'corto', 5, 9);
  assert.deepStrictEqual(plan.capas,
    ['fondo', 'personajes', 'lluvia', 'texto', 'token']);
  for (const e of plan.escenas) {
    assert.strictEqual(e.capas.length, 5);
    assert.ok(e.token.startsWith('AION-'));
    assert.ok(e.programaPremisa9.includes('EJECUTAR'));
    assert.ok(e.programaOndas.includes(e.token));
  }
});
