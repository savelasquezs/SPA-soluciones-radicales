# Storyboard · Seguimiento de sedes

- ID `sedes-seguimiento-v1`
- Ruta **Clientes → Negocio → Sede**
- Rol Administrador, consulta

## Objetivo y evidencia

Consultar puestos, revisiones, hallazgos, evidencias e historial de servicios de una Sede. Las reglas están en `docs/product/site-monitoring.md`, respaldadas por `e2e/site-insights.spec.ts`. Se usa una Sede ficticia con puesto P-01, hallazgo de ejemplo y fotografías de muestra.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `site` | Mostrar la cabecera y las pestañas de la Sede de prueba. |
| `points` | Abrir Puestos de monitoreo y señalar los datos del puesto. |
| `reviews` | Abrir P-01 y mostrar revisiones. |
| `photo` | Abrir Fotos y ampliar la primera evidencia. |
| `findings` | Cerrar la consulta anterior, abrir Hallazgos y seleccionar la grieta de ejemplo. |
| `finding-detail` | Señalar la acción correctiva y abrir Fotos de apertura. |
| `history` | Abrir el historial y filtrar Finalizado. |
| `outro` | Cierre de marca. |

El Administrador consulta registros. No los crea ni modifica desde estas pestañas. Todas las fotografías y los datos de Servicios son ficticios.
