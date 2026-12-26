/*
 * Adaptadores de Aion: puentes entre todos los motores para que
 * cada mejora se aplique en los demás sin reescribir nada.
 *
 *   Premisa 9 ↔ Ondas        (vía ondas.js)
 *   Escena → activo reciclable
 *   Plan de video → programa Premisa 9
 *   Plan de video → tokens AION (vía atomos.js)
 *   Guion → escenas de video
 *   Acción de ChatIA → acción de Machine
 */
(function (global) {
  'use strict';

  function escenaAActivo(escena) {
    return { tipo: 'escena', nombre: escena.titulo,
      datos: { id: escena.id, texto: escena.texto,
        esfera: escena.esfera } };
  }

  function planAPremisa9(plan) {
    var accion = plan.formato === 'corto'
      ? 'generar-video-corto' : 'generar-video-largo';
    return '# Video ' + plan.formato + ' de ' + plan.escenas.length +
      ' escenas\nOBSERVAR estado\nEJECUTAR ' + accion;
  }

  function planATokens(atomos, video, plan, semilla) {
    return atomos.planIlimitado(video, plan.formato,
      plan.escenas.length, semilla || 9).tokens;
  }

  function guionAEscenas(botbit, guion) {
    return botbit.guionAEscenas(guion);
  }

  var ACCIONES_CHATIA = {
    'generar-video-corto': 'generar-video-corto',
    'generar-video-largo': 'generar-video-largo',
    'plan-reciclaje': null,
    'tokens': null
  };
  function accionChatiaAMachine(accion) {
    return Object.prototype.hasOwnProperty.call(ACCIONES_CHATIA, accion)
      ? ACCIONES_CHATIA[accion] : null;
  }

  function premisa9AOndas(ondas, programa) {
    return ondas.premisa9AOndas(programa);
  }
  function ondasAPremisa9(ondas, programa) {
    return ondas.ondasAPremisa9(programa);
  }

  var api = { escenaAActivo: escenaAActivo, planAPremisa9: planAPremisa9,
    planATokens: planATokens, guionAEscenas: guionAEscenas,
    accionChatiaAMachine: accionChatiaAMachine,
    premisa9AOndas: premisa9AOndas, ondasAPremisa9: ondasAPremisa9 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AionAdaptadores = api;
})(typeof window !== 'undefined' ? window : globalThis);
