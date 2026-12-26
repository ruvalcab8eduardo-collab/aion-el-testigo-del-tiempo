/*
 * BotBit — bot y bit autoreplicables y autoreparables de Aion,
 * con motor generador de video (MP4/WebM) desde el guion del E-book.
 *
 * Autoreplicación ACOTADA, nunca infinita: cada bot lleva generación
 * y presupuesto de copias; al agotarse, deja de replicarse. La parada
 * total del protocolo de límites manda sobre cualquier réplica.
 * Autoreparación: cada bot guarda suma de verificación de su estado;
 * si se corrompe, se restaura desde su copia sana o su semilla.
 *
 * Motor MP4: convierte el guion del E-book (escenas por capítulo)
 * en un plan de video y, en el navegador, lo graba con Canvas +
 * MediaRecorder (MP4 si el navegador lo soporta; si no, WebM).
 * Sin red y sin publicación: el archivo se descarga localmente.
 *
 * Funciona en el navegador (window.AionBotBit) y en Node.
 */
(function (global) {
  'use strict';

  var MAX_COPIAS = 16;        // presupuesto total de réplicas
  var MAX_GENERACION = 4;     // generaciones máximas
  var MAX_ESCENAS = 60;

  function suma(texto) {
    var s = 0;
    for (var i = 0; i < texto.length; i++) {
      s = (s * 31 + texto.charCodeAt(i)) % 1000003;
    }
    return s;
  }

  var contador = 0;

  function crearBot(opciones) {
    opciones = opciones || {};
    contador += 1;
    var bot = {
      id: 'bot-' + contador,
      nombre: opciones.nombre || 'BotBit',
      tarea: opciones.tarea || 'observar',
      generacion: opciones.generacion || 0,
      presupuesto: Math.min(
        opciones.presupuesto == null ? MAX_COPIAS : opciones.presupuesto,
        MAX_COPIAS),
      estado: opciones.estado || { ciclos: 0, notas: [] },
      semilla: null, suma: 0
    };
    bot.semilla = JSON.parse(JSON.stringify(bot.estado));
    bot.suma = suma(JSON.stringify(bot.estado));
    return bot;
  }

  function verificar(bot) {
    return bot && suma(JSON.stringify(bot.estado)) === bot.suma;
  }

  // Autoreparación: restaura el estado desde la semilla sana.
  function reparar(bot) {
    if (verificar(bot)) return { reparado: false, bot: bot };
    bot.estado = JSON.parse(JSON.stringify(bot.semilla));
    bot.suma = suma(JSON.stringify(bot.estado));
    return { reparado: true, bot: bot };
  }

  function trabajar(bot, nota) {
    reparar(bot);
    bot.estado.ciclos += 1;
    if (nota) bot.estado.notas.push(String(nota).slice(0, 120));
    bot.suma = suma(JSON.stringify(bot.estado));
    return bot;
  }

  /*
   * Autoreplicación acotada: devuelve las copias nuevas (0 si se
   * agotó el presupuesto o la generación, o si hay parada total).
   * Cada copia hereda tarea y semilla, con presupuesto decreciente:
   * la colonia total nunca supera MAX_COPIAS + 1.
   */
  function replicar(bot, opciones) {
    opciones = opciones || {};
    if (opciones.paradaTotal) return [];
    reparar(bot);
    if (bot.generacion >= MAX_GENERACION || bot.presupuesto <= 0) return [];
    var cuantas = Math.min(opciones.cuantas || 1, bot.presupuesto);
    var copias = [];
    for (var i = 0; i < cuantas; i++) {
      bot.presupuesto -= 1;
      copias.push(crearBot({
        nombre: bot.nombre, tarea: bot.tarea,
        generacion: bot.generacion + 1,
        presupuesto: Math.floor(bot.presupuesto / 2),
        estado: JSON.parse(JSON.stringify(bot.semilla))
      }));
    }
    return copias;
  }

  // Colonia completa: replica por generaciones hasta agotar límites.
  function colonia(semillaBot, opciones) {
    opciones = opciones || {};
    var todos = [semillaBot];
    var frente = [semillaBot];
    while (frente.length && todos.length <= MAX_COPIAS) {
      var siguiente = [];
      frente.forEach(function (bot) {
        replicar(bot, opciones).forEach(function (copia) {
          if (todos.length <= MAX_COPIAS) {
            todos.push(copia); siguiente.push(copia);
          }
        });
      });
      frente = siguiente;
    }
    return todos;
  }

  /*
   * Guion del E-book -> escenas de video.
   * Formato: líneas «# Título» abren escena; el texto siguiente es
   * la narración en pantalla. Sin títulos, cada párrafo es escena.
   */
  function guionAEscenas(guion) {
    var escenas = [];
    var actual = null;
    String(guion || '').split(/\r?\n/).forEach(function (linea) {
      var titulo = linea.match(/^#\s+(.*)$/);
      if (titulo) {
        actual = { titulo: titulo[1].trim(), texto: '' };
        escenas.push(actual);
      } else if (linea.trim()) {
        if (!actual) {
          actual = { titulo: 'Escena ' + (escenas.length + 1), texto: '' };
          escenas.push(actual);
        }
        actual.texto = (actual.texto + ' ' + linea.trim()).trim();
      }
    });
    return escenas.filter(function (e) { return e.titulo || e.texto; })
      .slice(0, MAX_ESCENAS);
  }

  // Plan del motor de video: duración por escena según su texto.
  function planVideo(guion, opciones) {
    opciones = opciones || {};
    var escenas = guionAEscenas(guion).map(function (e, i) {
      var palabras = (e.titulo + ' ' + e.texto).split(/\s+/).length;
      return {
        n: i + 1, titulo: e.titulo, texto: e.texto,
        segundos: Math.max(2, Math.min(12, Math.round(palabras / 2.5))),
        esfera: ['pasado', 'presente', 'futuro'][i % 3]
      };
    });
    return {
      formato: opciones.formato || 'mp4',
      ancho: 1280, alto: 720, fps: 30,
      escenas: escenas,
      segundosTotales: escenas.reduce(function (s, e) {
        return s + e.segundos;
      }, 0)
    };
  }

  /*
   * Motor generador (solo navegador): dibuja cada escena en canvas
   * —esfera, título y texto— y graba con MediaRecorder. Devuelve una
   * promesa con el Blob; MP4 si el navegador lo soporta, si no WebM.
   */
  function generarVideo(guion, opciones) {
    opciones = opciones || {};
    if (typeof document === 'undefined' ||
        typeof MediaRecorder === 'undefined') {
      return Promise.reject(new Error(
        'El motor de video necesita un navegador con MediaRecorder'));
    }
    var plan = planVideo(guion, opciones);
    if (!plan.escenas.length) {
      return Promise.reject(new Error('Guion sin escenas'));
    }
    var canvas = document.createElement('canvas');
    canvas.width = plan.ancho; canvas.height = plan.alto;
    var ctx = canvas.getContext('2d');
    var colores = { pasado: '#ffaa00', presente: '#00ffff', futuro: '#aa00ff' };
    function dibujar(escena, progreso) {
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, plan.ancho, plan.alto);
      var radio = 90 + 30 * Math.sin(progreso * Math.PI);
      var grad = ctx.createRadialGradient(640, 260, 10, 640, 260, radio);
      grad.addColorStop(0, colores[escena.esfera]);
      grad.addColorStop(1, '#333333');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(640, 260, radio, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffcc00';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(escena.titulo.slice(0, 60), 640, 470, 1100);
      ctx.fillStyle = '#e0e0e0';
      ctx.font = '28px system-ui, sans-serif';
      var palabras = escena.texto.split(/\s+/);
      var lineas = [], linea = '';
      palabras.forEach(function (p) {
        if ((linea + ' ' + p).length > 64) { lineas.push(linea); linea = p; }
        else linea = (linea + ' ' + p).trim();
      });
      if (linea) lineas.push(linea);
      lineas.slice(0, 4).forEach(function (l, i) {
        ctx.fillText(l, 640, 530 + i * 38, 1100);
      });
      ctx.fillStyle = '#888888';
      ctx.font = '22px system-ui, sans-serif';
      ctx.fillText('Aion: El Testigo del Tiempo · El cristal sigue vivo',
        640, 680);
    }
    var mime = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm']
      .filter(function (m) { return MediaRecorder.isTypeSupported(m); })[0];
    if (!mime) return Promise.reject(new Error('Sin formato de video soportado'));
    var grabadora = new MediaRecorder(canvas.captureStream(plan.fps),
      { mimeType: mime });
    var trozos = [];
    grabadora.ondataavailable = function (e) {
      if (e.data.size) trozos.push(e.data);
    };
    return new Promise(function (resolve) {
      grabadora.onstop = function () {
        resolve({ blob: new Blob(trozos, { type: mime }),
          extension: mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm', plan: plan });
      };
      grabadora.start();
      var inicio = performance.now();
      var totalMs = plan.segundosTotales * 1000;
      (function cuadro(ahora) {
        var t = (ahora - inicio) / 1000;
        var acumulado = 0, escena = plan.escenas[plan.escenas.length - 1];
        for (var i = 0; i < plan.escenas.length; i++) {
          if (t < acumulado + plan.escenas[i].segundos) {
            escena = plan.escenas[i];
            dibujar(escena, (t - acumulado) / escena.segundos);
            break;
          }
          acumulado += plan.escenas[i].segundos;
        }
        if (ahora - inicio < totalMs) requestAnimationFrame(cuadro);
        else grabadora.stop();
      })(inicio);
    });
  }

  var GUION_EBOOK = [
    '# Aion: El Testigo del Tiempo',
    'Kael no viajó en el tiempo. Construyó una máquina que lo observa.',
    '# Tres esferas',
    'Pasado, presente y futuro coexisten, como fotogramas de un ' +
      'universo de bloque.',
    '# Premisa 9',
    'Nueve premisas en anillo: observar, ejecutar, automatizar, ' +
      'permitir, limitar y evolucionar con aprobación humana.',
    '# Ondas',
    'Magnéticas que recuerdan, cósmicas que atraviesan, luz que anuncia.',
    '# El cristal sigue vivo',
    '27 capítulos. Un testigo que no debería existir.'
  ].join('\n');

  var api = {
    MAX_COPIAS: MAX_COPIAS, MAX_GENERACION: MAX_GENERACION,
    crearBot: crearBot, verificar: verificar, reparar: reparar,
    trabajar: trabajar, replicar: replicar, colonia: colonia,
    guionAEscenas: guionAEscenas, planVideo: planVideo,
    generarVideo: generarVideo, GUION_EBOOK: GUION_EBOOK
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AionBotBit = api;
})(typeof window !== 'undefined' ? window : globalThis);
