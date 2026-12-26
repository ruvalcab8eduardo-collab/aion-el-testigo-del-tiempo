/*
 * ChatIA de Aion: agente conversacional local.
 *
 * Capacidades estilo asistente avanzado, sin red y sin claves:
 * entiende intenciones en español (generar video, reciclar,
 * explicar Premisa 9/Ondas/BotBit, personajes, continuidad),
 * recuerda el contexto de la conversación y devuelve acciones
 * que el panel ejecuta bajo el protocolo de límites. Es una IA
 * local de reglas y conocimiento de Aion, no un modelo externo.
 */
(function (global) {
  'use strict';

  function normalizar(texto) {
    return String(texto || '').toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  var CONOCIMIENTO = [
    { claves: ['premisa 9', 'premisa9', 'lenguaje'],
      respuesta: 'Premisa 9 es el lenguaje de Aion: nueve premisas en anillo ' +
        '(OBSERVAR ◉, PASADO ◐, PRESENTE ●, FUTURO ◑, EJECUTAR ▶, ' +
        'AUTOMATIZAR ↻, PERMITIR ◇, LIMITAR ⬢, EVOLUCIONAR ✦). Ejemplo: ' +
        'EJECUTAR generar-video-corto.' },
    { claves: ['onda', 'magnetica', 'cosmica', 'luz'],
      respuesta: 'El lenguaje Ondas emite en tres portadoras: MAGNETICA 〰 ' +
        'que recuerda, COSMICA ✧ que atraviesa el bloque y LUZ ☀ que ' +
        'anuncia. RESONAR emite en las tres a la vez.' },
    { claves: ['botbit', 'bot', 'bit', 'replica'],
      respuesta: 'BotBit se replica con presupuesto acotado (máx. 16 copias, ' +
        '4 generaciones) y se repara desde su semilla. La parada total ' +
        'manda sobre cualquier réplica.' },
    { claves: ['kael'],
      respuesta: 'Kael es El Testigo: no viajó en el tiempo, construyó una ' +
        'máquina que lo observa. Su cristal sigue vivo.' },
    { claves: ['sigrid', 'viking'],
      respuesta: 'Sigrid Valkyrsdóttir lidera a los vikingos del vacío, ' +
        'los Hijos del Norte.' },
    { claves: ['ixchel', 'maya'],
      respuesta: 'Ixchel Tun es maya de las estrellas, Hija del Sol, ' +
        'lectora del tiempo en el cielo.' },
    { claves: ['olvido', 'enemigo'],
      respuesta: 'El Olvido es el enemigo sin nombre: borra fotogramas ' +
        'del universo de bloque.' },
    { claves: ['continuidad', 'historia', 'capitulo'],
      respuesta: 'La continuidad: el cristal despierta, tres esferas, ' +
        'vikingos del vacío y mayas de las estrellas se encuentran en la ' +
        'Tierra-Renacida, Premisa 9, Ondas, BotBit, El Olvido y la ' +
        'batalla del Cinturón de Hueso. 27 capítulos.' },
    { claves: ['limite', 'parada', 'permiso', 'seguridad'],
      respuesta: 'Protocolo de límites: parada total, aprobación humana ' +
        'para lo sensible, permisos auto/pedir/bloquear con expiración y ' +
        'auditoría de cada decisión.' }
  ];

  function ChatIA() { this.historial = []; }
  ChatIA.prototype.responder = function (mensaje) {
    var texto = normalizar(mensaje);
    var respuesta = null, accion = null;
    if (/video corto|corto/.test(texto) && /genera|crea|haz|quiero/.test(texto)) {
      accion = 'generar-video-corto';
      respuesta = 'Genero el video corto (9:16) con la continuidad de Aion.';
    } else if (/video largo|largo/.test(texto) &&
               /genera|crea|haz|quiero/.test(texto)) {
      accion = 'generar-video-largo';
      respuesta = 'Genero el video largo (16:9, 12 escenas) con banda sonora.';
    } else if (/atomo|proton|foton|token|ilimitado/.test(texto)) {
      accion = 'plan-reciclaje';
      respuesta = 'El motor Átomos·Protones·Fotones convierte energía ' +
        'simulada en metadatos y genera un token local AION por escena, ' +
        'con videos largos y cortos sin límite de escenas desde una semilla.';
    } else if (/recicl/.test(texto)) {
      accion = 'plan-reciclaje';
      respuesta = 'Los agentes recicladores reutilizan escenas, personajes ' +
        'y ondas sin regenerar: largo → corto, escena → póster, onda → ' +
        'banda sonora.';
    } else if (/hola|buenas/.test(texto)) {
      respuesta = 'Hola. Soy ChatIA de Aion. Pídeme un video, un plan de ' +
        'reciclaje o pregúntame por Premisa 9, Ondas, BotBit o los personajes.';
    } else {
      for (var i = 0; i < CONOCIMIENTO.length; i++) {
        var tema = CONOCIMIENTO[i];
        if (tema.claves.some(function (c) { return texto.indexOf(c) >= 0; })) {
          respuesta = tema.respuesta;
          break;
        }
      }
    }
    if (!respuesta) {
      respuesta = 'Puedo generar video largo o corto, reciclar activos y ' +
        'explicar Premisa 9, Ondas, BotBit, personajes y continuidad. ' +
        '¿Qué hacemos?';
    }
    this.historial.push({ tu: String(mensaje), chatia: respuesta,
      accion: accion });
    if (this.historial.length > 50) this.historial.shift();
    return { respuesta: respuesta, accion: accion };
  };

  var api = { ChatIA: ChatIA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AionChatIA = api;
})(typeof window !== 'undefined' ? window : globalThis);
