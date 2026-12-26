# Ondas — lenguaje de ondas magnéticas, cósmicas y de luz

Lenguaje propio de Aion para comunicarse entre esferas. Tres
portadoras coexisten, como pasado, presente y futuro:

| Portadora | Glifo | Esfera | Significado |
|---|---|---|---|
| `MAGNETICA` | 〰 | pasado | Campo que recuerda y orienta |
| `COSMICA` | ✧ | presente | Fondo que atraviesa el bloque |
| `LUZ` | ☀ | futuro | Fotón que viaja y anuncia |

## Gramática

```
MAGNETICA <mensaje> [HZ <frecuencia>] [FASE <grados>]
COSMICA   <mensaje> [HZ <frecuencia>] [FASE <grados>]
LUZ       <mensaje> [HZ <frecuencia>] [FASE <grados>]
RESONAR   <mensaje>                  # emite en las tres portadoras
ESCUCHAR  MAGNETICA|COSMICA|LUZ|TODO
```

Ejemplo:

```
MAGNETICA el cristal recuerda
COSMICA el bloque coexiste
LUZ el futuro anuncia
ESCUCHAR TODO
```

Cada mensaje viaja como señal (frecuencia, amplitud, fase y suma de
verificación). Al escuchar se verifica la suma: una onda dañada se
detecta y se repara desde su copia resonante sana.

## Adaptador Premisa 9 ↔ Ondas

Cada premisa viaja en su portadora natural (PASADO→MAGNETICA,
PRESENTE/OBSERVAR/AUTOMATIZAR→COSMICA, FUTURO/EJECUTAR/EVOLUCIONAR→LUZ,
PERMITIR/LIMITAR→MAGNETICA) y el mensaje conserva la sentencia
original, así la traducción de vuelta es exacta. En el Panel Edward:
botón «Adaptar Premisa 9 → Ondas».

## BotBit y motor MP4

- **BotBit** (`app/botbit.js`): bot y bit autoreplicables con
  presupuesto acotado (máx. 16 copias, 4 generaciones; la parada
  total impide replicarse) y autoreparables desde su semilla con
  suma de verificación.
- **Motor de video**: convierte el guion del E-book (`EBOOK.md`) en
  escenas y genera un MP4 en el navegador (WebM si no soporta MP4),
  con descarga local. Sin red y sin publicación.

## Ondas y video

Cada esfera suena en su registro en la banda sonora del video
(pasado/magnética grave, presente/cósmica media, futuro/luz
aguda), y `RESONAR` anuncia el programa en las tres portadoras
antes de generar: `RESONAR el cristal sigue vivo`.
