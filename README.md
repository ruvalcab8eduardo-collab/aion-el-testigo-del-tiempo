# Aion: El Testigo del Tiempo

Proyecto de e-book, serie de 27 capítulos (15 min c/u) y aplicación web promocional.
Historia de Kael y la máquina del tiempo Aion.

## Contenido
- `ebook/`: E-book completo en Markdown
- `guion/`: Índice de 27 capítulos
- `app/`: Aplicación web simple (HTML/CSS/JS)
- `promocion/`: Textos para redes sociales

## App web y Panel Edward

**En línea:** https://ruvalcab8eduardo-collab.github.io/aion-el-testigo-del-tiempo/
· Panel Edward: https://ruvalcab8eduardo-collab.github.io/aion-el-testigo-del-tiempo/panel-edward.html
(GitHub Pages desde la rama `gh-pages`; al actualizar `app/` en `main`,
hay que refrescar esa rama para republicar.)

- `app/index.html`: página principal de Aion, con enlace directo al panel.
- `app/panel-edward.html`: **Panel Edward**, centro de control local que corre
  en el navegador, sin servidor ni red. Desde la página principal se llega con
  el botón «Panel Edward + Machine».
- `app/machine.js`: **Machine**, motor local de tareas con cola secuencial,
  estados, logs e historial de ejecuciones.
- `app/panel-edward.js` / `app/panel-edward.css`: interfaz y estilo del panel.

El panel ya incluye, en la rama principal:

1. **Dashboard de estado**: sistema, Machine, procesos, módulos e integraciones
   (lo no conectado en vivo se marca como tal; no se inventan datos).
2. **Automatizaciones programables**: acciones seguras que se ejecutan solas
   cada cierto número de minutos mientras el panel esté abierto, con pausa,
   edición, historial y persistencia en el navegador.
3. **Protocolo de límites**: Machine solo persigue los objetivos registrados;
   las acciones sensibles esperan aprobación humana; la parada total cancela
   la cola y desprograma las automatizaciones hasta reanudar; cada decisión
   queda en un registro de auditoría persistente.
4. **Automatización de permisos**: reglas configurables por acción (o comodín)
   con modos auto / pedir aprobación / bloquear, para que Machine decida sola
   lo seguro y escale a humano lo sensible. Una acción sensible nunca se
   auto-aprueba por defecto: exige confirmación humana explícita en el panel
   y una expiración de máximo 24 horas. Las reglas vencidas dejan de aplicar,
   la parada total está por encima de cualquier regla y cada decisión
   automática se audita con la regla que la causó.
5. **Universo de bloque**: interruptor Lineal ↔ Bloque; en Bloque, el
   historial (pasado), lo que corre o espera (presente) y las
   automatizaciones programadas (futuro) coexisten en un solo mapa
   temporal, con estados vacíos honestos cuando aún no hay datos.
6. **Lenguaje Premisa 9**: lenguaje propio de Aion, circular y no lineal,
   con nueve premisas en anillo (observar, pasado, presente, futuro,
   ejecutar, automatizar, permitir, limitar, evolucionar) para aplicar,
   ejecutar y evolucionar el sistema desde el panel. Se ejecuta a través
   de Machine respetando el protocolo de límites: lo sensible pide
   aprobación humana, ampliar permisos y evolucionar solo crean propuestas
   pendientes de aprobación, y la parada total manda sobre todo.
   Gramática y ejemplos en `PREMISA9.md`.

Las acciones de ejemplo son locales y seguras: no usan la red, no tocan
archivos y no publican nada (la acción sensible de ejemplo es una simulación).

## Cómo probarlo

Abre `app/index.html` en tu navegador y entra al Panel Edward, o abre
`app/panel-edward.html` directamente. No requiere servidor.

Pruebas de Machine (Node.js):

```sh
node --test app/machine.test.js app/premisa9.test.js
```

## Despliegue

Sitio estático; ver `DEPLOY.md`.

## BotBit, Ondas y motor MP4

Añadido sin quitar nada: bot y bit autoreplicables con presupuesto
acotado y autoreparables (`app/botbit.js`), lenguaje **Ondas** de
ondas magnéticas, cósmicas y de luz con adaptador Premisa 9 ↔ Ondas
(`app/ondas.js`, gramática en `ONDAS.md`), guion del E-book aplicable
a la aplicación (`EBOOK.md`) y motor generador de video MP4/WebM
desde ese guion, local y sin publicación. Todo vive en la sección
«BotBit, Ondas y motor MP4» del Panel Edward, bajo el protocolo de
límites: la parada total impide replicarse.

## Motor de video largo y corto

`app/video.js` genera video MP4 (WebM si el navegador no soporta
MP4) con los personajes y escenas de la continuidad de Aion —
Kael, Sigrid Valkyrsdóttir, Ixchel Tun y El Olvido; Tierra-Renacida,
tres esferas, Cinturón de Hueso— en formato largo 16:9 (12 escenas,
60 s) y corto vertical 9:16 (5 escenas, 15 s), local y sin
publicación. Detalle en `VIDEO.md`.
