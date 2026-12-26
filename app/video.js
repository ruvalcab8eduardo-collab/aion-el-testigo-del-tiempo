/*
 * Motor de video largo y corto de Aion: El Testigo del Tiempo.
 *
 * Personajes y escenas según la continuidad del proyecto: Kael y su
 * cristal, Sigrid Valkyrsdóttir (vikingos del vacío), Ixchel Tun
 * (mayas de las estrellas), El Olvido, la Tierra-Renacida y el
 * Cinturón de Hueso. Son personajes originales de Aion dibujados
 * proceduralmente en canvas (figura, vestuario, arma y aura por
 * personaje) sobre escenarios reales de la historia: órbita,
 * cristal despierto, tres esferas, batalla del Cinturón de Hueso.
 *
 * Formatos:
 *   largo  16:9 1280x720 — recorrido completo de la continuidad
 *   corto  9:16 720x1280 — gancho vertical para redes
 * Graba con MediaRecorder: MP4 si el navegador lo soporta, si no
 * WebM. Local, sin red y sin publicación.
 *
 * Funciona en el navegador (window.AionVideo) y en Node (planes).
 */
(function (global) {
  'use strict';

  var PERSONAJES = {
    kael: { nombre: 'Kael', rol: 'El Testigo', color: '#ffcc00',
      capa: '#1a1a2e', piel: '#d9a066', pelo: '#222222',
      arma: 'cristal', aura: '#ffcc00' },
    sigrid: { nombre: 'Sigrid Valkyrsdóttir', rol: 'Vikinga del vacío',
      color: '#00ffff', capa: '#0d2b3e', piel: '#e8b98a', pelo: '#e8d44d',
      arma: 'hacha', aura: '#00ffff' },
    ixchel: { nombre: 'Ixchel Tun', rol: 'Maya de las estrellas',
      color: '#ff66aa', capa: '#2e0d24', piel: '#a0663a', pelo: '#111111',
      arma: 'lanza', aura: '#ff66aa' },
    olvido: { nombre: 'El Olvido', rol: 'El enemigo sin nombre',
      color: '#aa00ff', capa: '#0a0014', piel: '#3a3a4a', pelo: '#000000',
      arma: 'sombra', aura: '#aa00ff' }
  };

  // Continuidad de Aion, escena por escena.
  var ESCENAS = [
    { id: 'cristal', titulo: 'El cristal despierta', fondo: 'orbita',
      personajes: ['kael'], esfera: 'presente',
      texto: 'Kael no viajó en el tiempo. Construyó una máquina que lo observa.' },
    { id: 'esferas', titulo: 'Tres esferas', fondo: 'esferas',
      personajes: ['kael'], esfera: 'presente',
      texto: 'Pasado, presente y futuro coexisten en un universo de bloque.' },
    { id: 'vikingos', titulo: 'Vikingos del vacío', fondo: 'nave',
      personajes: ['sigrid'], esfera: 'pasado',
      texto: 'Sigrid Valkyrsdóttir cruza el vacío entre mundos.' },
    { id: 'mayas', titulo: 'Mayas de las estrellas', fondo: 'piramide',
      personajes: ['ixchel'], esfera: 'pasado',
      texto: 'Ixchel Tun lee el tiempo en las estrellas.' },
    { id: 'encuentro', titulo: 'El primer intercambio', fondo: 'tierra',
      personajes: ['sigrid', 'ixchel'], esfera: 'presente',
      texto: 'Los Hijos del Norte y del Sol se encuentran en la órbita de la Tierra-Renacida.' },
    { id: 'premisa9', titulo: 'Premisa 9', fondo: 'anillo',
      personajes: ['kael'], esfera: 'futuro',
      texto: 'Nueve premisas en anillo: el lenguaje moldea el tiempo.' },
    { id: 'ondas', titulo: 'Ondas', fondo: 'ondas',
      personajes: ['kael', 'ixchel'], esfera: 'futuro',
      texto: 'Magnéticas que recuerdan, cósmicas que atraviesan, luz que anuncia.' },
    { id: 'botbit', titulo: 'BotBit', fondo: 'bits',
      personajes: ['kael'], esfera: 'futuro',
      texto: 'Bits que se replican con límite y se reparan desde su semilla.' },
    { id: 'olvido', titulo: 'El Olvido', fondo: 'sombra',
      personajes: ['olvido'], esfera: 'pasado',
      texto: 'El enemigo sin nombre borra fotogramas del bloque.' },
    { id: 'cinturon', titulo: 'Cinturón de Hueso', fondo: 'batalla',
      personajes: ['sigrid', 'ixchel', 'olvido'], esfera: 'presente',
      texto: 'La primera batalla conjunta en el Cinturón de Hueso.' },
    { id: 'testigo', titulo: 'El Testigo', fondo: 'orbita',
      personajes: ['kael', 'sigrid', 'ixchel'], esfera: 'presente',
      texto: '27 capítulos. Un testigo que no debería existir.' },
    { id: 'cierre', titulo: 'El cristal sigue vivo', fondo: 'cristal',
      personajes: ['kael'], esfera: 'futuro',
      texto: 'Aion: El Testigo del Tiempo. El cristal sigue vivo.' }
  ];

  var FORMATOS = {
    largo: { ancho: 1280, alto: 720, segundosPorEscena: 5,
      escenas: ESCENAS.map(function (e) { return e.id; }) },
    corto: { ancho: 720, alto: 1280, segundosPorEscena: 3,
      escenas: ['cristal', 'encuentro', 'olvido', 'cinturon', 'cierre'] }
  };

  function plan(formato) {
    var f = FORMATOS[formato];
    if (!f) throw new Error('Formato desconocido: ' + formato);
    var escenas = f.escenas.map(function (id, i) {
      var e = ESCENAS.filter(function (x) { return x.id === id; })[0];
      return { n: i + 1, id: e.id, titulo: e.titulo, texto: e.texto,
        fondo: e.fondo, esfera: e.esfera,
        personajes: e.personajes.slice(),
        segundos: f.segundosPorEscena };
    });
    return { formato: formato, ancho: f.ancho, alto: f.alto, fps: 30,
      escenas: escenas,
      segundosTotales: escenas.length * f.segundosPorEscena };
  }

  // --- Dibujo procedural (solo navegador) ---

  function estrellas(ctx, w, h, semilla) {
    ctx.fillStyle = '#ffffff';
    for (var i = 0; i < 140; i++) {
      var x = (Math.sin(semilla * 999 + i * 37.7) * 0.5 + 0.5) * w;
      var y = (Math.cos(semilla * 777 + i * 53.3) * 0.5 + 0.5) * h * 0.8;
      ctx.globalAlpha = 0.25 + ((i * 7) % 10) / 14;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function fondo(ctx, escena, w, h, progreso) {
    var cielo = ctx.createLinearGradient(0, 0, 0, h);
    cielo.addColorStop(0, '#050510');
    cielo.addColorStop(1, escena.fondo === 'sombra' ? '#14002a' : '#101a33');
    ctx.fillStyle = cielo;
    ctx.fillRect(0, 0, w, h);
    estrellas(ctx, w, h, escena.n);
    var cx = w / 2, cy = h * 0.38;
    if (escena.fondo === 'tierra' || escena.fondo === 'orbita') {
      var planeta = ctx.createRadialGradient(cx - 60, cy - 60, 20, cx, cy, 190);
      planeta.addColorStop(0, '#7fd4ff');
      planeta.addColorStop(0.6, '#1c5f9e');
      planeta.addColorStop(1, '#0a2440');
      ctx.fillStyle = planeta;
      ctx.beginPath(); ctx.arc(cx, cy, 180, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 300, 70, -0.25, 0, Math.PI * 2); ctx.stroke();
    } else if (escena.fondo === 'esferas') {
      [['#ffaa00', -0.28], ['#00ffff', 0], ['#aa00ff', 0.28]]
        .forEach(function (par) {
          var g = ctx.createRadialGradient(cx + par[1] * w, cy, 8,
            cx + par[1] * w, cy, 110);
          g.addColorStop(0, par[0]); g.addColorStop(1, '#222222');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx + par[1] * w, cy + Math.sin(progreso * 6 + par[1] * 9) * 14,
            100, 0, Math.PI * 2); ctx.fill();
        });
    } else if (escena.fondo === 'piramide') {
      ctx.fillStyle = '#2a1f14';
      ctx.beginPath();
      ctx.moveTo(cx - 320, h * 0.72); ctx.lineTo(cx, h * 0.2);
      ctx.lineTo(cx + 320, h * 0.72); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffcc00';
      ctx.fillRect(cx - 26, h * 0.2 - 8, 52, 26);
    } else if (escena.fondo === 'anillo') {
      ctx.strokeStyle = '#ffcc00'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx, cy, 170, 0, Math.PI * 2); ctx.stroke();
      for (var i = 0; i < 9; i++) {
        var a = progreso * Math.PI * 2 + i * Math.PI * 2 / 9;
        ctx.fillStyle = '#00ffff';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 170, cy + Math.sin(a) * 170, 13, 0,
          Math.PI * 2); ctx.fill();
      }
    } else if (escena.fondo === 'ondas') {
      ['#ffaa00', '#00ffff', '#ff66aa'].forEach(function (color, k) {
        ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.beginPath();
        for (var x = 0; x <= w; x += 8) {
          var y = cy + (k - 1) * 90 +
            Math.sin(x / 60 + progreso * 9 + k * 2) * 42;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
    } else if (escena.fondo === 'bits') {
      ctx.font = 'bold 30px monospace';
      for (var b = 0; b < 46; b++) {
        ctx.fillStyle = b % 3 ? '#00ffff' : '#ffcc00';
        ctx.globalAlpha = 0.35 + ((b * 13) % 10) / 16;
        ctx.fillText(b % 2 ? '1' : '0',
          (Math.sin(b * 41.3) * 0.5 + 0.5) * w,
          ((b * 67 + progreso * 260) % (h * 0.75)));
      }
      ctx.globalAlpha = 1;
    } else if (escena.fondo === 'cristal' || escena.fondo === 'nave' ||
               escena.fondo === 'batalla' || escena.fondo === 'sombra') {
      var pulso = 1 + Math.sin(progreso * Math.PI) * 0.25;
      var cristal = ctx.createLinearGradient(cx, cy - 190, cx, cy + 190);
      cristal.addColorStop(0, escena.fondo === 'sombra' ? '#aa00ff' : '#ffe98a');
      cristal.addColorStop(1, escena.fondo === 'sombra' ? '#1a0033' : '#b8860b');
      ctx.fillStyle = cristal;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 190 * pulso);
      ctx.lineTo(cx + 85, cy); ctx.lineTo(cx, cy + 190 * pulso);
      ctx.lineTo(cx - 85, cy); ctx.closePath(); ctx.fill();
    }
  }

  // Figura de personaje: aura, capa, cuerpo, cabeza, pelo y arma.
  function personaje(ctx, id, x, suelo, escala, progreso) {
    var p = PERSONAJES[id];
    var alto = 250 * escala;
    var balanceo = Math.sin(progreso * Math.PI * 2) * 5 * escala;
    ctx.save();
    ctx.translate(x, suelo + balanceo);
    var aura = ctx.createRadialGradient(0, -alto / 2, 8, 0, -alto / 2, alto * 0.75);
    aura.addColorStop(0, p.aura + '55'); aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(0, -alto / 2, alto * 0.75, 0, Math.PI * 2); ctx.fill();
    // capa
    ctx.fillStyle = p.capa;
    ctx.beginPath();
    ctx.moveTo(-52 * escala, 0); ctx.lineTo(-30 * escala, -alto * 0.82);
    ctx.lineTo(30 * escala, -alto * 0.82); ctx.lineTo(52 * escala, 0);
    ctx.closePath(); ctx.fill();
    // cuerpo
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(-30 * escala, 0); ctx.lineTo(-22 * escala, -alto * 0.72);
    ctx.lineTo(22 * escala, -alto * 0.72); ctx.lineTo(30 * escala, 0);
    ctx.closePath(); ctx.fill();
    // Persona real en silueta cinematográfica: sin caricatura,
    // rostro en sombra con luz de contorno, como los videos de
    // referencia. La versión fotorrealista se genera con IA.
    var sombra = ctx.createLinearGradient(-30 * escala, 0, 30 * escala, 0);
    sombra.addColorStop(0, '#05050a');
    sombra.addColorStop(0.75, p.piel);
    sombra.addColorStop(1, p.color);
    ctx.fillStyle = sombra;
    ctx.beginPath();
    ctx.ellipse(0, -alto * 0.86, 24 * escala, 30 * escala, 0, 0,
      Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.pelo;
    ctx.beginPath();
    ctx.ellipse(0, -alto * 0.92, 25 * escala, 18 * escala, 0, Math.PI,
      Math.PI * 2); ctx.fill();
    ctx.fillRect(-25 * escala, -alto * 0.92, 8 * escala, alto * 0.34);
    ctx.fillRect(17 * escala, -alto * 0.92, 8 * escala, alto * 0.34);
    // hombros y torso de persona, no de caricatura
    ctx.fillStyle = sombra;
    ctx.beginPath();
    ctx.ellipse(0, -alto * 0.68, 34 * escala, 16 * escala, 0, 0,
      Math.PI * 2); ctx.fill();
    // arma
    ctx.strokeStyle = '#dddddd'; ctx.lineWidth = 6 * escala;
    var manoX = 42 * escala, manoY = -alto * 0.55;
    if (p.arma === 'hacha') {
      ctx.beginPath(); ctx.moveTo(manoX, manoY + 40 * escala);
      ctx.lineTo(manoX, manoY - 70 * escala); ctx.stroke();
      ctx.fillStyle = '#cfd8dc';
      ctx.beginPath();
      ctx.moveTo(manoX, manoY - 70 * escala);
      ctx.lineTo(manoX + 44 * escala, manoY - 48 * escala);
      ctx.lineTo(manoX, manoY - 24 * escala); ctx.closePath(); ctx.fill();
    } else if (p.arma === 'lanza') {
      ctx.beginPath(); ctx.moveTo(manoX, manoY + 90 * escala);
      ctx.lineTo(manoX, manoY - 110 * escala); ctx.stroke();
      ctx.fillStyle = '#ffcc00';
      ctx.beginPath();
      ctx.moveTo(manoX, manoY - 140 * escala);
      ctx.lineTo(manoX + 13 * escala, manoY - 105 * escala);
      ctx.lineTo(manoX - 13 * escala, manoY - 105 * escala);
      ctx.closePath(); ctx.fill();
    } else if (p.arma === 'cristal') {
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath();
      ctx.moveTo(manoX, manoY - 46 * escala);
      ctx.lineTo(manoX + 20 * escala, manoY);
      ctx.lineTo(manoX, manoY + 46 * escala);
      ctx.lineTo(manoX - 20 * escala, manoY);
      ctx.closePath(); ctx.fill();
    } else { // sombra
      ctx.fillStyle = 'rgba(170,0,255,0.75)';
      ctx.beginPath();
      ctx.arc(manoX, manoY - 20 * escala, 34 * escala, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // nombre
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + Math.round(25 * escala) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.nombre, x, suelo + 36 * escala);
  }

  function dibujar(ctx, escena, progreso, w, h) {
    fondo(ctx, escena, w, h, progreso);
    var suelo = h * 0.8;
    var escala = Math.min(w, h) / 720;
    var n = escena.personajes.length;
    escena.personajes.forEach(function (id, i) {
      var x = w * (n === 1 ? 0.5 : 0.28 + 0.44 * i / (n - 1));
      personaje(ctx, id, x, suelo, escala, progreso + i * 0.2);
    });
    ctx.fillStyle = '#ffcc00';
    ctx.font = 'bold ' + Math.round(w * 0.038) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(escena.titulo, w / 2, h * 0.1, w * 0.92);
    ctx.fillStyle = '#ffffff';
    ctx.font = Math.round(w * 0.026) + 'px system-ui, sans-serif';
    var palabras = escena.texto.split(/\s+/), lineas = [], linea = '';
    palabras.forEach(function (palabra) {
      if ((linea + ' ' + palabra).length > 46) { lineas.push(linea); linea = palabra; }
      else linea = (linea + ' ' + palabra).trim();
    });
    if (linea) lineas.push(linea);
    lineas.slice(0, 3).forEach(function (l, i) {
      ctx.fillText(l, w / 2, h * 0.9 + i * w * 0.034, w * 0.92);
    });
  }

  /*
   * Banda sonora mejorada: arpegio por escena según su esfera
   * (pasado grave, presente medio, futuro agudo) con envolvente
   * suave, mezclada en la misma grabación del video.
   */
  var BASE_ESFERA = { pasado: 110, presente: 220, futuro: 440 };
  function notasEscena(escena) {
    var base = BASE_ESFERA[escena.esfera] || 220;
    return [1, 1.25, 1.5, 2].map(function (factor) {
      return Math.round(base * factor * 100) / 100;
    });
  }

  function bandaSonora(audioCtx, destino, p) {
    var t0 = audioCtx.currentTime + 0.05;
    p.escenas.forEach(function (escena, i) {
      var inicio = t0 + i * escena.segundos;
      notasEscena(escena).forEach(function (hz, k) {
        var osc = audioCtx.createOscillator();
        var ganancia = audioCtx.createGain();
        osc.type = escena.esfera === 'futuro' ? 'triangle' : 'sine';
        osc.frequency.value = hz;
        var t = inicio + k * (escena.segundos / 4);
        ganancia.gain.setValueAtTime(0, t);
        ganancia.gain.linearRampToValueAtTime(0.14, t + 0.12);
        ganancia.gain.linearRampToValueAtTime(0, t + escena.segundos / 4);
        osc.connect(ganancia); ganancia.connect(destino);
        osc.start(t); osc.stop(t + escena.segundos / 4 + 0.05);
      });
    });
  }

  /*
   * Modo cine creativo (como los videos de referencia): cámara que
   * acerca y panea, lluvia de partículas, brillo neón, viñeta,
   * barras cinematográficas y texto que aparece con rebote.
   */
  function dibujarCine(ctx, escena, progreso, w, h) {
    var zoom = 1 + progreso * 0.18;
    var paneo = (progreso - 0.5) * w * 0.05;
    ctx.save();
    ctx.translate(w / 2 + paneo, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h / 2);
    dibujar(ctx, escena, progreso, w, h);
    ctx.restore();
    // lluvia / partículas de luz
    ctx.strokeStyle = 'rgba(180,220,255,0.55)';
    ctx.lineWidth = 2;
    for (var i = 0; i < 70; i++) {
      var x = (Math.sin(i * 91.7) * 0.5 + 0.5) * w;
      var y = ((i * 137 + progreso * h * 1.6) % h);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 18);
      ctx.stroke();
    }
    // viñeta
    var vineta = ctx.createRadialGradient(w / 2, h / 2, h * 0.35,
      w / 2, h / 2, h * 0.85);
    vineta.addColorStop(0, 'transparent');
    vineta.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vineta;
    ctx.fillRect(0, 0, w, h);
    // barras cinematográficas en horizontal
    if (w > h) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h * 0.07);
      ctx.fillRect(0, h * 0.93, w, h * 0.07);
    }
    // texto con rebote al entrar la escena
    var rebote = Math.min(1, progreso * 4);
    var escala = 0.7 + 0.3 * (1 - Math.pow(1 - rebote, 3));
    ctx.save();
    ctx.translate(w / 2, h * 0.16);
    ctx.scale(escala, escala);
    ctx.globalAlpha = rebote;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c5f9e';
    ctx.lineWidth = 6;
    ctx.font = 'bold ' + Math.round(w * 0.045) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeText(escena.titulo, 0, 0, w * 0.9);
    ctx.fillText(escena.titulo, 0, 0, w * 0.9);
    ctx.restore();
  }

  function generar(formato, planExterno) {
    if (typeof document === 'undefined' ||
        typeof MediaRecorder === 'undefined') {
      return Promise.reject(new Error(
        'El motor de video necesita un navegador con MediaRecorder'));
    }
    var p = planExterno || plan(formato);
    var canvas = document.createElement('canvas');
    canvas.width = p.ancho; canvas.height = p.alto;
    var ctx = canvas.getContext('2d');
    var mime = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm']
      .filter(function (m) { return MediaRecorder.isTypeSupported(m); })[0];
    if (!mime) return Promise.reject(new Error('Sin formato de video soportado'));
    var flujo = canvas.captureStream(p.fps);
    var audioCtx = null;
    var Ctx = global.AudioContext || global.webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
      var destinoAudio = audioCtx.createMediaStreamDestination();
      destinoAudio.stream.getAudioTracks().forEach(function (pista) {
        flujo.addTrack(pista);
      });
      bandaSonora(audioCtx, destinoAudio, p);
    }
    var grabadora = new MediaRecorder(flujo,
      { mimeType: mime, videoBitsPerSecond: 6000000,
        audioBitsPerSecond: 128000 });
    var trozos = [];
    grabadora.ondataavailable = function (e) {
      if (e.data.size) trozos.push(e.data);
    };
    return new Promise(function (resolve) {
      grabadora.onstop = function () {
        if (audioCtx) audioCtx.close();
        resolve({ blob: new Blob(trozos, { type: mime }),
          extension: mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm', plan: p });
      };
      grabadora.start();
      var inicio = performance.now();
      var totalMs = p.segundosTotales * 1000;
      (function cuadro(ahora) {
        var t = (ahora - inicio) / 1000;
        var idx = Math.min(p.escenas.length - 1,
          Math.floor(t / p.escenas[0].segundos));
        var escena = p.escenas[idx];
        dibujarCine(ctx, escena,
          (t - idx * escena.segundos) / escena.segundos, p.ancho, p.alto);
        if (escena.token && global.AionCapas) {
          global.AionCapas.dibujarToken(ctx, escena, p.ancho, p.alto);
        }
        if (ahora - inicio < totalMs) requestAnimationFrame(cuadro);
        else grabadora.stop();
      })(inicio);
    });
  }

  var api = { PERSONAJES: PERSONAJES, ESCENAS: ESCENAS,
    FORMATOS: FORMATOS, plan: plan, generar: generar, dibujar: dibujar,
    notasEscena: notasEscena, dibujarCine: dibujarCine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AionVideo = api;
})(typeof window !== 'undefined' ? window : globalThis);
