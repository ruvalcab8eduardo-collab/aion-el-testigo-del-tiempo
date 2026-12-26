'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Atomos = require('./atomos.js');
const Video = require('./video.js');

test('plan ilimitado: cualquier número de escenas, largo y corto', () => {
  const largo = Atomos.planIlimitado(Video, 'largo', 120, 9);
  assert.strictEqual(largo.escenas.length, 120);
  assert.strictEqual(largo.segundosTotales, 600);
  const corto = Atomos.planIlimitado(Video, 'corto', 40, 9);
  assert.strictEqual(corto.ancho, 720);
  assert.strictEqual(corto.escenas.length, 40);
});

test('determinista: misma semilla, mismos tokens', () => {
  const a = Atomos.planIlimitado(Video, 'largo', 24, 42);
  const b = Atomos.planIlimitado(Video, 'largo', 24, 42);
  assert.deepStrictEqual(a.tokens, b.tokens);
  const c = Atomos.planIlimitado(Video, 'largo', 24, 43);
  assert.notDeepStrictEqual(a.tokens, c.tokens);
});

test('energía de partículas convertida en metadatos y token', () => {
  const p = Atomos.planIlimitado(Video, 'largo', 3, 9);
  for (const e of p.escenas) {
    assert.ok(e.metadatos.atomos >= 1);
    assert.ok(e.metadatos.protones >= 1);
    assert.ok(e.metadatos.fotones >= 0);
    assert.ok(e.metadatos.energia > 0);
    assert.ok(e.token.startsWith('AION-'));
  }
  assert.strictEqual(new Set(p.tokens).size, 3);
});
