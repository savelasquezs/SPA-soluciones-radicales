# Storyboard · Refuerzos y residenciales

- ID `tecnico-refuerzos-residenciales-v1`
- Rol Técnico asignado
- **Mis servicios → Revisión y cierre**

## Objetivo y evidencia

Distinguir ambos tipos de visitas y presentar el flujo simplificado. `docs/product/service-execution.md`, `TechnicianServiceReviewView.vue` y `e2e/technician-services.spec.ts` confirman el inicio en línea, productos, firmas y acciones disponibles al cerrar.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `ref` | Localizar el Refuerzo y abrirlo. |
| `products` | Revisar Productos previstos antes de iniciar. |
| `start-ref` | Iniciar y mostrar Revisión y cierre sin Áreas. |
| `home` | Cambiar al ejemplo residencial, revisar dirección e iniciar. |
| `close-home` | Mostrar la revisión residencial y las dos firmas requeridas. |
| `completed` | Abrir una visita residencial ficticia ya confirmada y señalar Reportar cobro. |
| `outro` | Cierre de marca. |

El montaje usa visitas aisladas y estáticas, sin firmas reales ni registro de pagos.
