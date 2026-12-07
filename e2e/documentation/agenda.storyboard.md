# Storyboard · Gestión de agenda

- ID `servicios-agenda-v1`
- Rol Administrador
- Pantalla **Servicios → Agenda**

## Objetivo y evidencia

Consultar Tabla y Semana, ubicar los filtros, reprogramar y cancelar. Las reglas de simultaneidad y cancelación están en `docs/product/service-scheduling.md`. Los controles y flujos se verifican en `src/views/AdminServicesView.vue`, `ServiceWeek.vue`, `ServiceQuickEditor.vue` y `e2e/admin-services.spec.ts`. Se usa una visita ficticia principal con refuerzo y se intercepta cada mutación.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `table` | Señalar pestaña Agenda y una fila programada. |
| `filters` | Señalar los controles de búsqueda y filtros. |
| `week` | Cambiar a Semana y señalar los bloques. |
| `open` | Abrir la reprogramación del Principal y confirmar que incluye su Refuerzo. |
| `change` | Ajustar fecha y guardar. Mostrar un cruce de técnicos.
| `resolve` | Elegir un técnico disponible y confirmar el cambio. |
| `cancel` | Volver a Tabla, abrir Cancelar e ingresar el motivo. |
| `history` | Confirmar y comprobar el estado Cancelado en Historial. |
| `outro` | Cierre de marca. |

El guion explica el tratamiento de cruces sin guardar sobre un horario ocupado. Las operaciones usan respuestas ficticias y ningún evento de Calendar se modifica.
