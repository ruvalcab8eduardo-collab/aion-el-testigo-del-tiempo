'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Ondas = require('./ondas.js');

test('codifica y decodifica en las tres portadoras', () => {
  for (const p of ['MAGNETICA', 'COSMICA', 'LUZ']) {
    const s = Ondas.codificar(p, 'El cristal sigue vivo');
    assert.strictEqual(Ondas.decodificar(s).mensaje, 'El cristal sigue vivo');
  }
});

test('detecta onda dañada y la repara desde copia resonante', () => {
  const sana = Ondas.codificar('LUZ', 'anuncio');
  const danada = { ...sana, mensaje: 'corrompido' };
  assert.strictEqual(Ondas.decodificar(danada).ok, false);
  const r = Ondas.reparar(danada, sana);
  assert.strictEqual(r.reparada, true);
  assert.strictEqual(Ondas.decodificar(r.senal).ok, true);
});

test('ejecuta programa con resonancia y escucha', () => {
  const r = Ondas.ejecutar('RESONAR hola bloque\nESCUCHAR TODO');
  assert.strictEqual(r.senales.length, 3);
  assert.strictEqual(r.escuchado.length, 3);
});

test('adaptador Premisa 9 <-> Ondas conserva la sentencia', () => {
  const p9 = 'OBSERVAR estado\nEJECUTAR revisar-estado\nLIMITAR TODO';
  const ondas = Ondas.premisa9AOndas(p9);
  assert.match(ondas, /COSMICA OBSERVAR estado/);
  assert.match(ondas, /LUZ EJECUTAR revisar-estado/);
  assert.strictEqual(Ondas.ondasAPremisa9(ondas), p9);
});

test('sonificación: registros grave, medio y agudo por portadora', () => {
  const mag = Ondas.notaAudible(Ondas.codificar('MAGNETICA', 'memoria'));
  const cos = Ondas.notaAudible(Ondas.codificar('COSMICA', 'bloque'));
  const luz = Ondas.notaAudible(Ondas.codificar('LUZ', 'anuncio'));
  assert.ok(mag.hz < cos.hz && cos.hz < luz.hz);
  assert.ok(luz.volumen > 0 && luz.volumen <= 0.2);
});

test('rechaza verbos y mensajes inválidos', () => {
  assert.throws(() => Ondas.parsear('GRITAR hola'));
  assert.throws(() => Ondas.codificar('LUZ', ''));
});
