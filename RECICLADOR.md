# Motores recicladores y ChatIA — Aion

Imágenes y videos reutilizables para reciclaje, con agentes IA
locales (sin red, sin claves, bajo el protocolo de límites).

## Activos reutilizables

Cada escena, personaje, onda, programa y guion es un activo con
huella (checksum): los duplicados se detectan y no se regeneran.
Catálogo inicial: 12 escenas, 4 personajes y 3 ondas de la
continuidad de Aion.

## Agentes

- **Agente Reciclador** (`app/reciclador.js`): plan de reciclaje
  por activo — escena → póster/miniatura/video corto/largo,
  personaje → póster/video, onda → banda sonora/anuncio,
  programa → automatización/video corto, guion → video/audio,
  video → corto/miniatura/póster. Reciclar cuenta usos y ahorra
  cómputo reutilizando sin regenerar.
- **Agente Guion**: recicla las escenas del catálogo en un guion.
- **ChatIA** (`app/chatia.js`): agente conversacional local en
  español. Entiende intenciones («genera un video corto»,
  «recicla las escenas»), recuerda la conversación y responde
  sobre Premisa 9, Ondas, BotBit, personajes, continuidad y
  protocolo de límites. Sus acciones se ejecutan en el panel
  bajo los límites de Machine. Es IA local de reglas y
  conocimiento de Aion, no un modelo externo.
