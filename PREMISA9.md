# Premisa 9 — el lenguaje de Aion

> El lenguaje con el que miramos el tiempo cambia lo que vemos.

Premisa 9 es el lenguaje propio de **Aion: El Testigo del Tiempo**, creado
para aplicar, ejecutar y evolucionar el sistema. Es **circular y no
lineal**: nueve premisas (glifos) dispuestas en anillo, sin principio ni
fin obligatorios. Un programa es una vuelta por el anillo, y en él
pasado, presente y futuro **coexisten** como fotogramas de un universo
de bloque, en vez de sucederse en línea recta.

## Las 9 premisas

| # | Premisa | Glifo | Significado |
|---|---------|-------|-------------|
| 1 | `OBSERVAR` | ◉ | Mirar el estado sin tocarlo |
| 2 | `PASADO` | ◐ | Marco de lo ya ejecutado (historial) |
| 3 | `PRESENTE` | ● | Marco de lo que corre o espera ahora |
| 4 | `FUTURO` | ◑ | Marco de lo programado (automatizaciones) |
| 5 | `EJECUTAR` | ▶ | Encolar una acción registrada en Machine |
| 6 | `AUTOMATIZAR` | ↻ | Programar una acción cada N minutos |
| 7 | `PERMITIR` | ◇ | Proponer una regla de permisos |
| 8 | `LIMITAR` | ⬢ | Restringir una acción o parar todo |
| 9 | `EVOLUCIONAR` | ✦ | Proponer evolución; un humano aprueba |

## Gramática

Una sentencia por línea; `#` comenta; mayúsculas y acentos no importan.

```
OBSERVAR [estado|pasado|presente|futuro]
PASADO | PRESENTE | FUTURO          (fija el marco temporal)
EJECUTAR <accion>
AUTOMATIZAR <accion> CADA <minutos>
PERMITIR <accion> AUTO|PEDIR|BLOQUEAR [DURANTE <minutos>]
LIMITAR <accion> | LIMITAR TODO
EVOLUCIONAR <texto libre>
```

Acciones registradas en el panel: `revisar-estado`, `contar-capitulos`,
`generar-resumen`, `simular-error` y `publicar-lanzamiento` (sensible,
simulada, sin red).

## Ejemplos

Observar el bloque:

```
PASADO
OBSERVAR pasado
PRESENTE
OBSERVAR estado
FUTURO
OBSERVAR futuro
```

Ejecutar y automatizar:

```
OBSERVAR estado
EJECUTAR revisar-estado
AUTOMATIZAR contar-capitulos CADA 60
```

Límites y evolución:

```
LIMITAR simular-error
PERMITIR revisar-estado AUTO DURANTE 120
EVOLUCIONAR revisar el estado cada mañana sin pedir permiso
```

## Reglas de seguridad (el protocolo manda)

El intérprete ejecuta **a través de Machine**, así que el protocolo de
límites y la automatización de permisos se aplican siempre:

- Solo corren objetivos registrados y permitidos; lo demás se bloquea.
- Las acciones sensibles esperan **aprobación humana**; un programa no
  puede saltársela.
- `PERMITIR ... AUTO/PEDIR` **no se aplica solo**: crea una propuesta
  pendiente. Solo una persona la aprueba en el panel, y auto-aprobar lo
  sensible sigue exigiendo expiración (máximo 24 h).
- `LIMITAR` restringe de inmediato (restringir es seguro) y
  `LIMITAR TODO` activa la parada total.
- Con la **parada total** activa, `EJECUTAR` no arranca nada y
  `AUTOMATIZAR` no programa nada.
- `EVOLUCIONAR` registra una propuesta de evolución a partir del uso;
  **nunca se auto-aplica**. Toda evolución que amplíe permisos exige
  aprobación humana explícita.
- Cada paso, propuesta y decisión queda en el **registro de auditoría**.
- Sin red, sin publicación, sin gasto.

## Dónde vive

- `app/premisa9.js`: analizador, intérprete y anillo SVG de las 9 premisas.
- `app/premisa9.test.js`: pruebas (`node --test app/premisa9.test.js`).
- Panel Edward: sección «Lenguaje Premisa 9» con editor, ejemplos
  precargados, anillo que ilumina las premisas usadas y propuestas con
  botones Aprobar/Rechazar. El modo **Bloque** del panel muestra pasado,
  presente y futuro coexistiendo en un solo mapa temporal.

## Capas del tiempo y bucles temporales

Tres capas coexisten sobre el mismo instante (`app/tiempo.js`):

- **Lineal**: duración con principio y fin; transcurrido, restante y
  progreso. En el lenguaje: `EJECUTAR <accion> DURANTE <minutos>` y
  `OBSERVAR lineal`.
- **Circular**: fase (0-360°) y ciclo de un periodo que vuelve.
  `OBSERVAR circular`.
- **Cruzado**: circular × lineal = una hélice. Cada vuelta regresa a
  la misma fase en otra altura, nunca al mismo punto.
  `OBSERVAR cruzado`. El Panel Edward lo dibuja y permite ajustar
  duración y periodo.

**Bucles temporales**: `AUTOMATIZAR <accion> CADA <minutos> VECES <n>`
crea un bucle acotado de n vueltas (1-100) que se cierra solo; ningún
bucle de Aion es infinito. `OBSERVAR bucles` los lista y la parada
total sigue por encima de cualquier bucle.

## Video automatizado

`EJECUTAR generar-video-corto` genera el video corto de Aion y
`AUTOMATIZAR generar-video-largo CADA 1440` programa el largo.
Ejemplo «Video automatizado» en el panel. Local, auditado y bajo
la parada total; nunca publica.
