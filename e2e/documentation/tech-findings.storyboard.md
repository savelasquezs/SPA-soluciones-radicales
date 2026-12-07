# Storyboard · Gestión de hallazgos

- ID `tecnico-hallazgos-v1`
- Rol Técnico asignado
- **Trabajo de campo → Área → Criterios**

## Objetivo y evidencia

Abrir un hallazgo desde su criterio, seguir un pendiente y registrar una resolución confirmada. `docs/product/service-execution.md` y `e2e/technician-services.spec.ts` describen la creación con observación y evidencia compartida, los resultados de seguimiento y el guardado offline.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `open` | Ir a Bodega y abrir Fotos y observación. |
| `describe` | Escribir la observación y adjuntar una foto sintética del criterio. |
| `save` | Guardar la evaluación con incumplimiento y comprobar el guardado local. |
| `follow-up` | Volver a Cocina, abrir el hallazgo anterior y marcar En proceso. |
| `close` | Volver a abrir el hallazgo anterior, pulsar Resuelto y confirmar. |
| `confirm` | Comprobar que el enlace al pendiente salió del recorrido. |
| `outro` | Cierre de marca. |

Datos y evidencia de demostración. Se simula una pérdida de red para mostrar los datos locales sin escribir en producción.
