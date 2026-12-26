'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Reciclador = require('./reciclador.js');
const Video = require('./video.js');
const { ChatIA } = require('./chatia.js');

test('catálogo de Aion: escenas, personajes y ondas reutilizables', () => {
  const catalogo = Reciclador.catalogoAion(Video);
  assert.strictEqual(catalogo.buscar('escena').length, 12);
  assert.strictEqual(catalogo.buscar('personaje').length, 4);
  assert.strictEqual(catalogo.buscar('onda').length, 3);
});

test('duplicados detectados por huella, sin regenerar', () => {
  const catalogo = new Reciclador.Catalogo();
  const a = catalogo.agregar({ tipo: 'escena', nombre: 'Cristal', datos: {} });
  const b = catalogo.agregar({ tipo: 'escena', nombre: 'Cristal', datos: {} });
  assert.strictEqual(a.duplicado, false);
  assert.strictEqual(b.duplicado, true);
  assert.strictEqual(catalogo.activos.length, 1);
});

test('agente reciclador: plan y reciclaje acotado', () => {
  const catalogo = Reciclador.catalogoAion(Video);
  const agente = new Reciclador.AgenteReciclador(catalogo);
  assert.ok(agente.plan().length >= 19);
  const r = agente.reciclar('El cristal despierta', 'poster');
  assert.strictEqual(r.destino, 'poster');
  assert.throws(() => agente.reciclar('MAGNETICA', 'video-largo'));
});

test('agente guion recicla escenas en guion', () => {
  const catalogo = Reciclador.catalogoAion(Video);
  const guion = new Reciclador.AgenteGuion(catalogo).guion();
  assert.ok(guion.includes('El cristal despierta'));
  assert.ok(guion.includes('El cristal sigue vivo'));
});

test('ChatIA entiende intenciones y conocimiento de Aion', () => {
  const chat = new ChatIA();
  assert.strictEqual(chat.responder('genera un video corto').accion,
    'generar-video-corto');
  assert.strictEqual(chat.responder('quiero el video largo').accion,
    'generar-video-largo');
  assert.strictEqual(chat.responder('recicla las escenas').accion,
    'plan-reciclaje');
  assert.ok(chat.responder('¿qué es Premisa 9?').respuesta.includes('anillo'));
  assert.ok(chat.responder('¿quién es Kael?').respuesta.includes('Testigo'));
});
