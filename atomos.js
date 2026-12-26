/*
 * Motor Átomos · Protones · Fotones de Aion.
 *
 * Simulación determinista: partículas (átomos que dan estructura,
 * protones que dan carga/ritmo y fotones que dan luz/color)
 * convierten su energía simulada en metadatos, y los metadatos
 * generan un token local AION por escena. Con una semilla se
 * generan videos largos y cortos sin límite de escenas: cada
 * escena nueva combina la continuidad de Aion con el estado de
 * las partículas, reproducible siempre desde la semilla.
 *
 * Honesto: es física simulada en el navegador, no partículas
 * reales ni criptomoneda; el token es un identificador local de
 * metadatos, sin valor monetario ni red.
 */
(function (global) {
  'use strict';

  // Generador pseudoaleatorio determinista (mulberry32).
  function rng(semilla) {
    var a = semilla >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function huella(texto) {
    var h1 = 5381, h2 = 52711;
    for (var i = 0; i < texto.length; i++) {
      h1 = ((h1 << 5) + h1 + texto.charCodeAt(i)) >>> 0;
      h2 = ((h2 << 5) + h2 ^ texto.charCodeAt(i)) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') +
      h2.toString(16).padStart(8, '0');
  }

  var PARTICULAS = {
    atomo: { simbolo: '⚛', rol: 'estructura', energiaBase: 13.6 },
    proton: { simbolo: '⊕', rol: 'carga y ritmo', energiaBase: 938.3 },
    foton: { simbolo: 'γ', rol: 'luz y color', energiaBase: 2.07 }
  };

  // Energía simulada (eV relativos) → metadatos → token AION local.
  function tokenDeMetadatos(metadatos) {
    return 'AION-' + huella(JSON.stringify(metadatos)).toUpperCase();
  }

  function escenaParticulas(semilla, n, base) {
    var azar = rng(semilla * 1000003 + n * 97);
    var atomos = 1 + Math.floor(azar() * 118);
    var protones = 1 + Math.floor(azar() * atomos);
    var fotones = Math.floor(azar() * 1000000);
    var energia = Math.round((atomos * PARTICULAS.atomo.energiaBase +
      protones * PARTICULAS.proton.energiaBase +
      fotones * PARTICULAS.foton.energiaBase / 1000) * 100) / 100;
    var metadatos = {
      escena: n, base: base.id, esfera: base.esfera,
      atomos: atomos, protones: protones, fotones: fotones,
      energia: energia,
      longitudOndaNm: 380 + Math.floor(azar() * 370),
      fase: Math.floor(azar() * 360)
    };
    return { n: n, titulo: base.titulo + ' · vuelta ' +
        (Math.floor((n - 1) / 12) + 1),
      texto: base.texto, fondo: base.fondo, esfera: base.esfera,
      personajes: base.personajes.slice(),
      metadatos: metadatos, token: tokenDeMetadatos(metadatos) };
  }

  /*
   * Plan ilimitado: cualquier número de escenas (largo o corto),
   * reproducible desde la semilla. La continuidad se recorre en
   * vueltas del bloque; cada vuelta cambia por las partículas.
   */
  function planIlimitado(video, formato, escenas, semilla) {
    if (!Number.isInteger(escenas) || escenas < 1) {
      throw new Error('Escenas debe ser un entero >= 1');
    }
    var base = video.plan(formato === 'corto' ? 'corto' : 'largo');
    var lista = [];
    for (var n = 1; n <= escenas; n++) {
      var origen = video.ESCENAS[(n - 1) % video.ESCENAS.length];
      var escena = escenaParticulas(semilla || 9, n, origen);
      escena.segundos = base.escenas[0].segundos;
      lista.push(escena);
    }
    return { formato: formato, ancho: base.ancho, alto: base.alto,
      fps: 30, semilla: semilla || 9, escenas: lista,
      segundosTotales: escenas * base.escenas[0].segundos,
      tokens: lista.map(function (e) { return e.token; }) };
  }

  var api = { PARTICULAS: PARTICULAS, escenaParticulas: escenaParticulas,
    planIlimitado: planIlimitado, tokenDeMetadatos: tokenDeMetadatos };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AionAtomos = api;
})(typeof window !== 'undefined' ? window : globalThis);
