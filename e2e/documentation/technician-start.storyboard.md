# Storyboard · Inicio del servicio

- ID `tecnico-inicio-servicio-v1`
- Rol Técnico asignado
- **Agenda → Mis servicios → Trabajo de campo**

## Objetivo y evidencia

Consultar la agenda personal y el servicio, confirmar la preparación en el celular y ejecutar el inicio en línea. `docs/product/service-execution.md`, `docs/product/technician-navigation.md` y `e2e/technician-services.spec.ts` describen la copia local y el inicio autoritativo.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `agenda` | Mostrar Mi agenda y señalar la visita asignada. |
| `pending` | Abrir Mis servicios y señalar el indicador de preparación. |
| `contact` | Abrir tarjeta y mostrar dirección, contacto y canales sin usarlos. |
| `products` | Abrir Productos previstos y señalar el producto. |
| `offline` | Simular pérdida de conexión y mostrar copia local con inicio inhabilitado. |
| `start` | Simular retorno de red y pulsar Iniciar servicio. |
| `outro` | Mantener cierre de marca. |

La visita, sesión, cuenta, fecha y pérdida de conexión son ficticias y deterministas. La grabación no escribe en el entorno real.
