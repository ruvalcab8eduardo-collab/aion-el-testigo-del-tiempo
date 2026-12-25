/*
 * Capas del tiempo de Aion: El Testigo del Tiempo.
 *
 * Tres capas que coexisten sobre el mismo instante:
 *   1. Lineal:   duración con principio y fin. Transcurrido, restante
 *                y progreso. Es el tiempo que se gasta.
 *   2. Circular: fase dentro de un ciclo que se repite (ángulo 0-360,
 *                número de ciclo). Es el tiempo que vuelve.
 *   3. Cruzado:  circular × lineal = hélice. Cada vuelta del círculo
 *                avanza sobre la línea: nunca regresas al mismo punto,
 *                regresas a la misma fase en otra altura. Es el tiempo
 *                que vuelve sin repetirse.
 *
 * Y los bucles temporales: repeticiones acotadas de una acción. Un
 * bucle de Aion nunca es infinito: exige un número de vueltas (máximo
 * 100), registra cada vuelta y puede cancelarse. La parada total del
 * protocolo de límites sigue por encima de cualquier bucle.
 *
 * Funciona en el navegador (window.AionTiempo) y en Node.
 */
(function (global) {
  'use strict';

  var MAX_VUELTAS = 100;
  var MINUTO = 60000;

  function positivo(nombre, valor) {
    var n = Number(valor);
    if (!isFinite(n) || n <= 0) {
      throw new Error(nombre + ' debe ser un número positivo.');
    }
    return n;
  }

  /* Capa lineal: duración entre inicio y fin, vista desde ahora. */
  function lineal(inicioMs, finMs, ahoraMs) {
    var inicio = Number(inicioMs), fin = Number(finMs);
    var ahora = ahoraMs == null ? Date.now() : Number(ahoraMs);
    if (!(fin > inicio)) throw new Error('El fin lineal debe ser posterior al inicio.');
    var duracion = fin - inicio;
    var transcurrido = Math.min(Math.max(ahora - inicio, 0), duracion);
    return {
      capa: 'lineal',
      inicio: inicio, fin: fin, ahora: ahora,
      duracionMs: duracion,
      transcurridoMs: transcurrido,
      restanteMs: duracion - transcurrido,
      progreso: transcurrido / duracion,
      estado: ahora < inicio ? 'antes' : (ahora >= fin ? 'despues' : 'durante')
    };
  }

  /* Capa circular: fase y ciclo de un periodo que se repite. */
  function circular(periodoMin, ahoraMs, origenMs) {
    var periodo = positivo('El periodo circular', periodoMin) * MINUTO;
    var ahora = ahoraMs == null ? Date.now() : Number(ahoraMs);
    var origen = origenMs == null ? 0 : Number(origenMs);
    var desdeOrigen = ahora - origen;
    var ciclo = Math.floor(desdeOrigen / periodo);
    var enCiclo = desdeOrigen - ciclo * periodo;
    return {
      capa: 'circular',
      periodoMin: Number(periodoMin),
      ciclo: ciclo,
      faseGrados: (enCiclo / periodo) * 360,
      progresoCiclo: enCiclo / periodo,
      msParaCerrarCiclo: periodo - enCiclo
    };
  }

  /*
   * Capa cruzada: circular × lineal. El punto vive en una hélice:
   * ángulo = fase del ciclo, altura = progreso lineal, vuelta = ciclo.
   * Dos instantes con la misma fase no son el mismo punto si la línea
   * avanzó: el bucle regresa a la fase, no al pasado.
   */
  function cruzado(duracionMin, periodoMin, ahoraMs, inicioMs) {
    var ahora = ahoraMs == null ? Date.now() : Number(ahoraMs);
    var inicio = inicioMs == null ? ahora : Number(inicioMs);
    var lin = lineal(inicio, inicio + positivo('La duración lineal', duracionMin) * MINUTO, ahora);
    var cir = circular(periodoMin, ahora, inicio);
    var rad = (cir.faseGrados * Math.PI) / 180;
    return {
      capa: 'cruzado',
      lineal: lin,
      circular: cir,
      punto: {
        x: Math.cos(rad),
        y: Math.sin(rad),
        altura: lin.progreso,
        anguloGrados: cir.faseGrados,
        vuelta: cir.ciclo
      },
      vueltasTotales: Math.ceil((Number(duracionMin)) / Number(periodoMin))
    };
  }

  /* Las tres capas del mismo instante, en un solo objeto. */
  function capas(duracionMin, periodoMin, ahoraMs, inicioMs) {
    var cruz = cruzado(duracionMin, periodoMin, ahoraMs, inicioMs);
    return { lineal: cruz.lineal, circular: cruz.circular, cruzado: cruz };
  }

  /*
   * Bucle temporal acotado. veces es obligatorio (1..100): en Aion no
   * existen bucles infinitos. Cada vuelta se registra; al completar
   * las vueltas el bucle se cierra solo.
   */
  function crearBucle(opciones) {
    opciones = opciones || {};
    if (!opciones.accion) throw new Error('El bucle necesita una acción.');
    var cadaMin = positivo('El intervalo del bucle', opciones.cadaMin);
    var veces = Number(opciones.veces);
    if (!Number.isInteger(veces) || veces < 1 || veces > MAX_VUELTAS) {
      throw new Error('Las vueltas del bucle deben ser un entero entre 1 y ' +
        MAX_VUELTAS + ': ningún bucle de Aion es infinito.');
    }
    var ahora = opciones.ahoraMs == null ? Date.now() : Number(opciones.ahoraMs);
    return {
      id: 'bucle-' + ahora.toString(36) + '-' +
        Math.floor(Math.random() * 1e6).toString(36),
      accion: String(opciones.accion),
      cadaMin: cadaMin,
      veces: veces,
      vueltasHechas: 0,
      estado: 'activo', // activo | completado | cancelado
      creadoEn: new Date(ahora).toISOString(),
      proximaVueltaEn: new Date(ahora + cadaMin * MINUTO).toISOString(),
      historial: []
    };
  }

  /* Registra una vuelta ejecutada. Devuelve el bucle actualizado. */
  function registrarVuelta(bucle, ahoraMs) {
    if (!bucle || bucle.estado !== 'activo') {
      throw new Error('Solo un bucle activo puede registrar vueltas.');
    }
    var ahora = ahoraMs == null ? Date.now() : Number(ahoraMs);
    bucle.vueltasHechas += 1;
    bucle.historial.push({
      vuelta: bucle.vueltasHechas,
      en: new Date(ahora).toISOString()
    });
    if (bucle.vueltasHechas >= bucle.veces) {
      bucle.estado = 'completado';
      bucle.proximaVueltaEn = null;
    } else {
      bucle.proximaVueltaEn =
        new Date(ahora + bucle.cadaMin * MINUTO).toISOString();
    }
    return bucle;
  }

  function cancelarBucle(bucle) {
    if (bucle && bucle.estado === 'activo') {
      bucle.estado = 'cancelado';
      bucle.proximaVueltaEn = null;
    }
    return bucle;
  }

  /*
   * Dibujo de la capa cruzada: la hélice vista de lado (espiral que
   * avanza) con el punto actual marcado. SVG propio, sin dependencias.
   */
  function svgCruzado(duracionMin, periodoMin, size, ahoraMs, inicioMs) {
    size = size || 260;
    var cruz = cruzado(duracionMin, periodoMin, ahoraMs, inicioMs);
    var vueltas = Math.max(1, cruz.vueltasTotales);
    var margen = 24;
    var ancho = size - margen * 2;
    var alto = size * 0.55;
    var cy = size / 2;
    var puntos = [];
    var pasos = Math.max(40, vueltas * 40);
    for (var i = 0; i <= pasos; i += 1) {
      var t = i / pasos;
      var x = margen + t * ancho;
      var y = cy + Math.sin(t * vueltas * Math.PI * 2) * (alto / 2 - 8);
      puntos.push(x.toFixed(1) + ',' + y.toFixed(1));
    }
    var px = margen + cruz.lineal.progreso * ancho;
    var py = cy + Math.sin(cruz.lineal.progreso * vueltas * Math.PI * 2) *
      (alto / 2 - 8);
    return '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size +
      '" height="' + size + '" role="img" aria-label="Tiempo circular ' +
      'cruzado con el lineal: una hélice">' +
      '<line x1="' + margen + '" y1="' + cy + '" x2="' + (size - margen) +
      '" y2="' + cy + '" stroke="#444" stroke-dasharray="4 4"/>' +
      '<polyline points="' + puntos.join(' ') + '" fill="none" ' +
      'stroke="#00ffff" stroke-width="2"/>' +
      '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) +
      '" r="6" fill="#ffcc00"/>' +
      '<text x="' + margen + '" y="' + (size - 8) +
      '" font-size="10" fill="#bbb">lineal →</text>' +
      '<text x="' + (size - margen) + '" y="16" text-anchor="end" ' +
      'font-size="10" fill="#bbb">circular ↻ ' + vueltas +
      ' vueltas</text></svg>';
  }

  var api = {
    MAX_VUELTAS: MAX_VUELTAS,
    lineal: lineal,
    circular: circular,
    cruzado: cruzado,
    capas: capas,
    crearBucle: crearBucle,
    registrarVuelta: registrarVuelta,
    cancelarBucle: cancelarBucle,
    svgCruzado: svgCruzado
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.AionTiempo = api;
  }
})(typeof window !== 'undefined' ? window : this);
