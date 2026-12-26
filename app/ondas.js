/*
 * Ondas — lenguaje de ondas magnéticas, cósmicas y de luz de Aion.
 *
 * Tres portadoras coexisten, como las tres esferas:
 *   MAGNETICA 〰  campo: atrae, orienta, guarda memoria (pasado)
 *   COSMICA   ✧  fondo: atraviesa el bloque entero (presente)
 *   LUZ       ☀  fotón: viaja y anuncia (futuro)
 *
 * Gramática (una sentencia por línea, # comenta):
 *   MAGNETICA <mensaje> [HZ <frecuencia>] [FASE <grados>]
 *   COSMICA   <mensaje> [HZ <frecuencia>] [FASE <grados>]
 *   LUZ       <mensaje> [HZ <frecuencia>] [FASE <grados>]
 *   ESCUCHAR  MAGNETICA|COSMICA|LUZ|TODO
 *   RESONAR   <mensaje>          (emite en las tres portadoras)
 *
 * Cada mensaje se codifica como señal: frecuencia, amplitud, fase y
 * una suma de verificación. Decodificar verifica la suma: una onda
 * dañada se detecta y se puede reparar desde su copia resonante.
 *
 * Adaptador: traduce Premisa 9 <-> Ondas para comunicarse entre
 * lenguajes sin perder la sentencia original.
 *
 * Seguridad: sin red, sin publicación, límites duros de tamaño.
 * Funciona en el navegador (window.AionOndas) y en Node.
 */
(function (global) {
  'use strict';

  var PORTADORAS = {
    MAGNETICA: { glifo: '〰', baseHz: 7.83, esfera: 'pasado',
      significado: 'Campo magnético: memoria y orientación' },
    COSMICA: { glifo: '✧', baseHz: 1420, esfera: 'presente',
      significado: 'Onda cósmica: fondo que atraviesa el bloque' },
    LUZ: { glifo: '☀', baseHz: 540000000000000, esfera: 'futuro',
      significado: 'Luz: fotón que viaja y anuncia' }
  };
  var MAX_MENSAJE = 280;
  var MAX_LINEAS = 100;

  function normalizar(texto) {
    return String(texto || '').normalize('NFD')
      .replace(/[̀-ͯ]/g, '').toUpperCase().trim();
  }

  function suma(texto) {
    var s = 0;
    for (var i = 0; i < texto.length; i++) {
      s = (s * 31 + texto.charCodeAt(i)) % 1000003;
    }
    return s;
  }

  // Codifica un mensaje como señal en una portadora.
  function codificar(portadora, mensaje, opciones) {
    opciones = opciones || {};
    var p = PORTADORAS[normalizar(portadora)];
    if (!p) throw new Error('Portadora desconocida: ' + portadora);
    var texto = String(mensaje || '').trim();
    if (!texto) throw new Error('Mensaje vacío');
    if (texto.length > MAX_MENSAJE) {
      throw new Error('Mensaje demasiado largo (máx. ' + MAX_MENSAJE + ')');
    }
    var hz = Number(opciones.hz) > 0 ? Number(opciones.hz) : p.baseHz;
    var fase = ((Number(opciones.fase) || 0) % 360 + 360) % 360;
    return {
      portadora: normalizar(portadora), glifo: p.glifo,
      esfera: p.esfera, mensaje: texto, hz: hz, fase: fase,
      amplitud: Math.min(1, 0.3 + texto.length / MAX_MENSAJE),
      suma: suma(normalizar(portadora) + '|' + texto + '|' + hz + '|' + fase)
    };
  }

  // Decodifica y verifica; si la suma no coincide, la onda está dañada.
  function decodificar(senal) {
    if (!senal || !PORTADORAS[senal.portadora]) {
      return { ok: false, motivo: 'señal inválida' };
    }
    var esperada = suma(senal.portadora + '|' + senal.mensaje + '|' +
      senal.hz + '|' + senal.fase);
    if (esperada !== senal.suma) {
      return { ok: false, motivo: 'onda dañada: suma no coincide' };
    }
    return { ok: true, mensaje: senal.mensaje, portadora: senal.portadora };
  }

  // Repara una onda dañada desde una copia resonante sana.
  function reparar(senal, copia) {
    if (decodificar(senal).ok) return { reparada: false, senal: senal };
    if (copia && decodificar(copia).ok &&
        copia.mensaje && copia.portadora === senal.portadora) {
      return { reparada: true, senal: codificar(copia.portadora,
        copia.mensaje, { hz: copia.hz, fase: copia.fase }) };
    }
    return { reparada: false, senal: senal, motivo: 'sin copia sana' };
  }

  function parsear(programa) {
    var lineas = String(programa || '').split(/\r?\n/);
    if (lineas.length > MAX_LINEAS) {
      throw new Error('Programa demasiado largo (máx. ' + MAX_LINEAS + ' líneas)');
    }
    var sentencias = [];
    lineas.forEach(function (linea, i) {
      var limpia = linea.replace(/#.*$/, '').trim();
      if (!limpia) return;
      var m = limpia.match(/^(\S+)\s*(.*)$/);
      var verbo = normalizar(m[1]);
      var resto = (m[2] || '').trim();
      var hz = null, fase = null;
      resto = resto.replace(/\bHZ\s+([0-9.]+)/i, function (_, v) {
        hz = Number(v); return '';
      }).replace(/\bFASE\s+(-?[0-9.]+)/i, function (_, v) {
        fase = Number(v); return '';
      }).trim();
      if (PORTADORAS[verbo]) {
        sentencias.push({ linea: i + 1, tipo: 'emitir', portadora: verbo,
          mensaje: resto, hz: hz, fase: fase });
      } else if (verbo === 'RESONAR') {
        sentencias.push({ linea: i + 1, tipo: 'resonar', mensaje: resto });
      } else if (verbo === 'ESCUCHAR') {
        var cual = normalizar(resto) || 'TODO';
        if (cual !== 'TODO' && !PORTADORAS[cual]) {
          throw new Error('Línea ' + (i + 1) + ': portadora desconocida ' + resto);
        }
        sentencias.push({ linea: i + 1, tipo: 'escuchar', portadora: cual });
      } else {
        throw new Error('Línea ' + (i + 1) + ': verbo de ondas desconocido ' + m[1]);
      }
    });
    return sentencias;
  }

  // Ejecuta un programa Ondas: emite señales y escucha las emitidas.
  function ejecutar(programa) {
    var sentencias = parsear(programa);
    var senales = [];
    var escuchado = [];
    sentencias.forEach(function (s) {
      if (s.tipo === 'emitir') {
        senales.push(codificar(s.portadora, s.mensaje,
          { hz: s.hz, fase: s.fase }));
      } else if (s.tipo === 'resonar') {
        Object.keys(PORTADORAS).forEach(function (p) {
          senales.push(codificar(p, s.mensaje));
        });
      } else if (s.tipo === 'escuchar') {
        senales.forEach(function (senal) {
          if (s.portadora === 'TODO' || senal.portadora === s.portadora) {
            var d = decodificar(senal);
            if (d.ok) escuchado.push(d);
          }
        });
      }
    });
    return { senales: senales, escuchado: escuchado };
  }

  /*
   * Adaptador Premisa 9 <-> Ondas.
   * Cada premisa viaja en su portadora natural y el mensaje conserva
   * la sentencia original, así la traducción de vuelta es exacta.
   */
  var PREMISA_A_PORTADORA = {
    OBSERVAR: 'COSMICA', PASADO: 'MAGNETICA', PRESENTE: 'COSMICA',
    FUTURO: 'LUZ', EJECUTAR: 'LUZ', AUTOMATIZAR: 'COSMICA',
    PERMITIR: 'MAGNETICA', LIMITAR: 'MAGNETICA', EVOLUCIONAR: 'LUZ'
  };

  function premisa9AOndas(programa) {
    return String(programa || '').split(/\r?\n/).map(function (linea) {
      var limpia = linea.replace(/#.*$/, '').trim();
      if (!limpia) return null;
      var verbo = normalizar(limpia.split(/\s+/)[0]);
      var portadora = PREMISA_A_PORTADORA[verbo];
      if (!portadora) throw new Error('Premisa desconocida: ' + verbo);
      return portadora + ' ' + limpia;
    }).filter(Boolean).join('\n');
  }

  function ondasAPremisa9(programa) {
    return parsear(programa).filter(function (s) {
      return s.tipo === 'emitir';
    }).map(function (s) { return s.mensaje; }).join('\n');
  }

  /*
   * Sonificación: cada portadora se escucha en su registro audible
   * (magnética grave, cósmica media, luz aguda); la fase mueve el
   * paneo estéreo y la amplitud el volumen. Puro y comprobable.
   */
  var REGISTRO = { MAGNETICA: 110, COSMICA: 440, LUZ: 1320 };
  function notaAudible(senal) {
    if (!senal || !REGISTRO[senal.portadora]) {
      throw new Error('Señal inválida');
    }
    var desplazamiento = (senal.suma % 12) / 12; // hasta una octava
    return {
      hz: Math.round(REGISTRO[senal.portadora] *
        Math.pow(2, desplazamiento) * 100) / 100,
      paneo: Math.round(Math.sin(senal.fase * Math.PI / 180) * 100) / 100,
      volumen: Math.round(senal.amplitud * 20) / 100,
      segundos: 0.9
    };
  }

  // Reproduce las señales con WebAudio (solo navegador, tras un clic).
  function reproducir(senales) {
    var Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) return Promise.reject(new Error('Sin WebAudio en este navegador'));
    var ctx = new Ctx();
    var t = ctx.currentTime + 0.05;
    senales.slice(0, 24).forEach(function (senal) {
      var nota = notaAudible(senal);
      var osc = ctx.createOscillator();
      var ganancia = ctx.createGain();
      osc.frequency.value = nota.hz;
      osc.type = senal.portadora === 'LUZ' ? 'triangle' : 'sine';
      ganancia.gain.setValueAtTime(0, t);
      ganancia.gain.linearRampToValueAtTime(nota.volumen, t + 0.08);
      ganancia.gain.linearRampToValueAtTime(0, t + nota.segundos);
      var destino = ganancia;
      if (ctx.createStereoPanner) {
        var paneo = ctx.createStereoPanner();
        paneo.pan.value = nota.paneo;
        ganancia.connect(paneo); destino = paneo;
      }
      osc.connect(ganancia); destino.connect(ctx.destination);
      osc.start(t); osc.stop(t + nota.segundos + 0.05);
      t += nota.segundos * 0.75;
    });
    return Promise.resolve({ notas: Math.min(senales.length, 24) });
  }

  var EJEMPLOS = [
    { titulo: 'Tres portadoras',
      programa: 'MAGNETICA el cristal recuerda\n' +
        'COSMICA el bloque coexiste\nLUZ el futuro anuncia\nESCUCHAR TODO' },
    { titulo: 'Resonancia',
      programa: 'RESONAR El cristal sigue vivo\nESCUCHAR LUZ' }
  ];

  var api = {
    PORTADORAS: PORTADORAS, EJEMPLOS: EJEMPLOS,
    codificar: codificar, decodificar: decodificar, reparar: reparar,
    parsear: parsear, ejecutar: ejecutar,
    premisa9AOndas: premisa9AOndas, ondasAPremisa9: ondasAPremisa9,
    notaAudible: notaAudible, reproducir: reproducir
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AionOndas = api;
})(typeof window !== 'undefined' ? window : globalThis);
