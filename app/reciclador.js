/*
 * Motores recicladores de Aion con agentes IA locales.
 *
 * Imágenes y videos reutilizables para reciclaje: cada escena,
 * personaje, onda y programa de Premisa 9 es un activo con huella
 * (checksum). Los agentes lo catalogan, detectan duplicados y
 * proponen planes de reciclaje: largo → corto, escena → póster,
 * onda → banda sonora, guion → video. Todo local, acotado y sin
 * red; los agentes proponen, la persona decide (protocolo de
 * límites de Aion).
 */
(function (global) {
  'use strict';

  var MAX_ACTIVOS = 256;

  function huella(texto) {
    var h = 5381;
    for (var i = 0; i < texto.length; i++) {
      h = ((h << 5) + h + texto.charCodeAt(i)) >>> 0;
    }
    return h.toString(16);
  }

  function Catalogo() {
    this.activos = [];
    this.porHuella = {};
  }
  Catalogo.prototype.agregar = function (activo) {
    if (this.activos.length >= MAX_ACTIVOS) {
      throw new Error('Catálogo lleno (' + MAX_ACTIVOS + ' activos)');
    }
    if (!activo || !activo.tipo || !activo.nombre) {
      throw new Error('Activo inválido: necesita tipo y nombre');
    }
    var clave = huella(activo.tipo + '|' + activo.nombre + '|' +
      JSON.stringify(activo.datos || {}));
    if (this.porHuella[clave]) {
      return { activo: this.porHuella[clave], duplicado: true };
    }
    var registro = { id: 'activo-' + (this.activos.length + 1),
      tipo: activo.tipo, nombre: activo.nombre,
      datos: activo.datos || {}, huella: clave, usos: 0 };
    this.activos.push(registro);
    this.porHuella[clave] = registro;
    return { activo: registro, duplicado: false };
  };
  Catalogo.prototype.buscar = function (tipo) {
    return this.activos.filter(function (a) { return a.tipo === tipo; });
  };

  // Agente Reciclador: propone cómo reutilizar cada activo.
  var RECICLAJES = {
    escena: ['poster', 'miniatura', 'video-corto', 'video-largo'],
    personaje: ['poster', 'video-corto', 'video-largo'],
    onda: ['banda-sonora', 'anuncio'],
    programa: ['automatizacion', 'video-corto'],
    guion: ['video-largo', 'video-corto', 'audio'],
    video: ['video-corto', 'miniatura', 'poster']
  };
  function AgenteReciclador(catalogo) { this.catalogo = catalogo; }
  AgenteReciclador.prototype.plan = function () {
    return this.catalogo.activos.map(function (a) {
      return { activo: a.nombre, tipo: a.tipo,
        reutilizarComo: (RECICLAJES[a.tipo] || []).slice() };
    });
  };
  AgenteReciclador.prototype.reciclar = function (nombre, destino) {
    var activo = this.catalogo.activos.filter(function (a) {
      return a.nombre === nombre;
    })[0];
    if (!activo) throw new Error('Activo no encontrado: ' + nombre);
    if ((RECICLAJES[activo.tipo] || []).indexOf(destino) === -1) {
      throw new Error(activo.tipo + ' no se recicla como ' + destino);
    }
    activo.usos += 1;
    return { origen: activo.nombre, tipo: activo.tipo, destino: destino,
      huella: activo.huella, usos: activo.usos,
      nota: 'Reutilizado sin regenerar: ahorro de cómputo' };
  };

  // Agente Guion: convierte activos en un guion reciclado.
  function AgenteGuion(catalogo) { this.catalogo = catalogo; }
  AgenteGuion.prototype.guion = function () {
    var escenas = this.catalogo.buscar('escena');
    return escenas.map(function (e, i) {
      return '# ' + (i + 1) + '. ' + e.nombre + '\n' +
        (e.datos.texto || '');
    }).join('\n\n');
  };

  // Catálogo inicial desde la continuidad de Aion (video.js).
  function catalogoAion(video) {
    var catalogo = new Catalogo();
    video.ESCENAS.forEach(function (e) {
      catalogo.agregar({ tipo: 'escena', nombre: e.titulo,
        datos: { id: e.id, texto: e.texto, esfera: e.esfera } });
    });
    Object.keys(video.PERSONAJES).forEach(function (id) {
      var p = video.PERSONAJES[id];
      catalogo.agregar({ tipo: 'personaje', nombre: p.nombre,
        datos: { rol: p.rol } });
    });
    ['MAGNETICA', 'COSMICA', 'LUZ'].forEach(function (portadora) {
      catalogo.agregar({ tipo: 'onda', nombre: portadora, datos: {} });
    });
    return catalogo;
  }

  var api = { Catalogo: Catalogo, AgenteReciclador: AgenteReciclador,
    AgenteGuion: AgenteGuion, catalogoAion: catalogoAion,
    huella: huella, MAX_ACTIVOS: MAX_ACTIVOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AionReciclador = api;
})(typeof window !== 'undefined' ? window : globalThis);
