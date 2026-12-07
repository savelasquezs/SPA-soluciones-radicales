# Storyboard · Puestos de monitoreo

- ID `tecnico-puestos-monitoreo-v1`
- Rol Técnico asignado
- **Trabajo de campo → Área → Puestos**

## Objetivo y evidencia

Instalar una trampa, verificar su número y documentar la revisión de un puesto existente. `docs/product/service-execution.md` y `e2e/technician-services.spec.ts` cubren el consecutivo al sincronizar, los estados, cantidades y foto obligatoria al cambiar a Dañado o Fuera de uso.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `points` | Abrir Puestos y seleccionar Agregar puesto. |
| `create` | Elegir Trampa y escribir una ubicación opcional. |
| `installed` | Guardar y verificar número asignado y estado Instalado. |
| `review` | Abrir D-01 y cambiar su estado a Dañado. |
| `captures` | Escribir la cantidad observada de cucaracha. |
| `proof` | Adjuntar evidencia ficticia y anotar la condición del puesto. |
| `save` | Guardar sin conexión y verificar el estado local. |
| `outro` | Cierre de marca. |

La asociación de Producto de cebo continúa pendiente en `docs/product/service-execution.md` y queda fuera de la demostración. Toda la evidencia y los datos son ficticios.
