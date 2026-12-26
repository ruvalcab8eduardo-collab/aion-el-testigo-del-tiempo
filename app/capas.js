/*
 * Video en capas de Aion + token independiente.
 *
 * Capas: fondo → personajes → lluvia/luz → texto → token.
 * El lenguaje creado (Premisa 9 + Ondas + Átomos) genera los
 * metadatos y el token AION de cada escena de forma autónoma:
 * funciona en cualquier navegador o herramienta gratuita, sin
 * depender de Pecas ni de ningún servidor.
 */
(function (global) {
  'use strict';

  var CAPAS = ['fondo', 'personajes', 'lluvia', 'texto', 'token'];

  function planCapas(atomos, video, formato, escenas, semilla) {
    var plan = atomos.planIlimitado(video, formato, escenas, semilla);
    plan.capas = CAPAS.slice();
    plan.escenas.forEach(function (escena) {
      escena.capas = CAPAS.map(function (nombre) {
        return { nombre: nombre, token: escena.token,
          energia: escena.metadatos.energia };
      });
      escena.programaPremisa9 = 'OBSERVAR ' + escena.esfera +
        '\nEJECUTAR generar-video-' + formato;
      escena.programaOndas = 'RESONAR ' + escena.token;
    });
    return plan;
  }

  // Dibuja la capa token sobre el video en capas.
  function dibujarToken(ctx, escena, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(w * 0.04, h * 0.9, w * 0.92, h * 0.055);
    ctx.fillStyle = '#ffcc00';
    ctx.font = 'bold ' + Math.round(w * 0.024) + 'px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('♻ ' + escena.token + ' · ⚛' + escena.metadatos.atomos +
      ' ⊕' + escena.metadatos.protones + ' γ' + escena.metadatos.fotones,
      w / 2, h * 0.937, w * 0.9);
    ctx.restore();
  }

  var api = { CAPAS: CAPAS, planCapas: planCapas,
    dibujarToken: dibujarToken };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AionCapas = api;
})(typeof window !== 'undefined' ? window : globalThis);
