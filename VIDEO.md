# Motor de video largo y corto — Aion: El Testigo del Tiempo

Genera video MP4 (WebM si el navegador no soporta MP4) en el
navegador, localmente y sin publicación, con los personajes y
escenas de la continuidad de Aion dibujados proceduralmente:
Kael y su cristal, Sigrid Valkyrsdóttir, Ixchel Tun y El Olvido,
sobre la órbita de la Tierra-Renacida, las tres esferas, la
pirámide de las estrellas, el anillo de Premisa 9, las ondas, los
bits y la batalla del Cinturón de Hueso.

## Formatos

- **Largo** — 1280×720 (16:9), 12 escenas de la continuidad
  completa, 5 s por escena (60 s).
- **Corto** — 720×1280 (9:16 vertical, para redes), 5 escenas
  gancho: cristal, encuentro, El Olvido, Cinturón de Hueso y
  cierre, 3 s por escena (15 s).

## Continuidad (orden del video largo)

1. El cristal despierta — Kael
2. Tres esferas — Kael
3. Vikingos del vacío — Sigrid
4. Mayas de las estrellas — Ixchel
5. El primer intercambio — Sigrid e Ixchel, Tierra-Renacida
6. Premisa 9 — Kael, anillo de nueve glifos
7. Ondas — Kael e Ixchel
8. BotBit — Kael
9. El Olvido — el enemigo sin nombre
10. Cinturón de Hueso — primera batalla conjunta
11. El Testigo — los tres juntos
12. El cristal sigue vivo — cierre

En el Panel Edward, sección «BotBit, Ondas y motor MP4»:
botones **Video largo MP4** y **Video corto MP4**. El archivo se
descarga localmente; publicarlo requiere tu autorización, como
siempre.

## Automatización y audio

- Acciones de Machine `generar-video-largo` y `generar-video-corto`,
  invocables desde Premisa 9 y desde automatizaciones del panel:

  ```
  EJECUTAR generar-video-corto
  AUTOMATIZAR generar-video-largo CADA 1440
  ```

  Bajo el protocolo de límites: la parada total manda, todo queda
  auditado y nada se publica; el archivo se descarga localmente.
- Banda sonora integrada en la grabación: arpegio por escena según
  su esfera (pasado grave, presente medio, futuro agudo), en la
  misma pista del MP4/WebM.

## Modo cine creativo

Como los videos de referencia de Eduardo: cámara que acerca y
panea, lluvia de partículas, viñeta, barras cinematográficas en
horizontal y título que entra con rebote y contorno. Es el modo
por defecto al generar video largo, corto e ilimitado.
