# Adaptadores y correcciones — Aion

Puentes entre motores (`app/adaptadores.js`) para que cada mejora
se aplique en los demás sin reescribir nada:

- Premisa 9 ↔ Ondas
- Escena → activo reciclable
- Plan de video → programa Premisa 9 ejecutable
- Plan de video → tokens AION
- Guion del E-book → escenas de video
- Acción de ChatIA → acción de Machine

## Correcciones de esta revisión

- ChatIA: la intención de átomos/token ahora dispara `tokens`
  (antes caía en el plan de reciclaje) y el panel genera los tokens.
- Entrada de escenas ilimitadas con tope de interfaz (1000) para
  no congelar el navegador; el motor sigue sin límite de diseño.
- Auditoría: sintaxis de todos los JS, ids duplicados en app y
  panel (ninguno), orden de scripts y suite completa en verde.
