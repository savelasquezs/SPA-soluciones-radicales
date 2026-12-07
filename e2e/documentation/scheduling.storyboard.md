# Storyboard · Programación de servicios

- ID `servicios-programacion-v1`
- Rol activo Administrador
- Pantalla **Servicios → Programar servicio**

## Objetivo

Programar servicios para un Negocio y una Casa con horario, duración, equipo, productos y valor correctos. Reconocer la propuesta de Refuerzo configurable.

## Evidencia y datos

- `docs/product/service-scheduling.md` define las reglas de tarifa, refuerzo y productos.
- `src/components/domain/services/ServiceForm.vue` y `ServiceScheduleFields.vue` definen los controles usados.
- `e2e/admin-services.spec.ts` verifica negocios con refuerzo y residenciales con valor.
- Usar Negocio y Casa ficticios, fechas de demostración, técnicos sintéticos y servicios locales sin Calendario ni cobro real.

## Escenas

| Segmento | Acción y estado final |
| --- | --- |
| `intro` | Mantener la portada de marca. |
| `open` | Abrir el formulario desde Servicios. |
| `site` | Buscar Casa Verde y seleccionar Laureles. La tarifa se refleja en el resumen. |
| `schedule` | Revisar fecha, modificar la duración y asignar responsable. |
| `team` | Añadir un colaborador en el selector del Principal. |
| `reinforcement` | Mostrar la segunda visita sin cobro y ajustar su fecha sugerida. |
| `products` | Elegir un producto del catálogo de demostración. |
| `lot` | Registrar el lote y el vencimiento en el renglón del producto. |
| `save` | Revisar y guardar la programación. Comprobar el Principal y el Refuerzo. |
| `residential` | Abrir otro formulario y elegir una Casa. Mostrar dirección. |
| `price` | Escribir el importe de esta visita y seleccionar responsable. |
| `save-home` | Guardar y comprobar que se creó la visita residencial sin refuerzo. |
| `outro` | Mantener el cierre de marca. |

La narración y los subtítulos provienen de `scheduling.narration.json`. La aplicación local usa respuestas sintéticas verificadas y no ejecuta cobros ni envía invitaciones.
