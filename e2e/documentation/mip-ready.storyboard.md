# Storyboard · Recorrido y evaluación MIP

- ID `tecnico-evaluacion-mip-v1`
- Rol Técnico asignado
- **Trabajo de campo → Área**

## Objetivo y evidencia

Ordenar el recorrido y registrar evaluaciones y excepciones. Fuente `docs/product/service-execution.md`, `docs/product/service-area-route.md` y casos de `e2e/technician-services.spec.ts`. El escenario usa Cocina y Bodega de una Sede ficticia.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `route` | Abrir Ordenar Áreas y mover Cocina después de Bodega. |
| `area` | Aplicar orden, seleccionar Cocina y revisar criterio. |
| `evaluate` | Elegir Cumple parcialmente. |
| `note` | Abrir observación y escribir un resultado de demostración. |
| `blocked` | Seleccionar Bodega, abrir el registro de excepción, indicar motivo y adjuntar una imagen ficticia. |
| `saved` | Guardar y permanecer en el área para ver el registro. |
| `outro` | Cierre de marca. |

La fotografía y los datos operativos son de demostración. La grabación no usa servicios ni evidencias de producción.
