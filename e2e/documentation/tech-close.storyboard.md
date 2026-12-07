# Storyboard · Finalización del servicio

- ID `tecnico-finalizacion-v1`
- Rol Técnico asignado
- **Trabajo de campo → Vehículos → Cierre**

## Objetivo y evidencia

Confirmar vehículos atendidos, completar firmas, entender la cola sin conexión y abrir el envío opcional. Se apoya en `docs/product/service-execution.md`, `docs/product/site-vehicles.md`, `docs/product/service-report.md`, `TechnicianServiceReviewView.vue` y los casos E2E de cierre y selección de vehículos.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `pending` | Entrar en Cierre y señalar la revisión de pendientes y los vehículos. |
| `vehicles` | Seleccionar ABC001 y confirmar la selección. |
| `notes` | Agregar una recomendación antes de firmar. |
| `tech-sign` | Dibujar símbolo ficticio para la firma técnica y aceptar. |
| `client-sign` | Dibujar segundo símbolo ficticio, aceptar y revisar nombre. |
| `offline` | Simular desconexión y finalizar. Mostrar que quedó pendiente. |
| `synced` | Restaurar red y verificar Trabajo completado con respuesta sintética del servidor. |
| `send` | Abrir Enviar informe y mostrar la selección de destinatarios, sin solicitar un envío. |
| `outro` | Cierre de marca. |

No se registran firmas humanas, cargas reales, certificados de producción ni correo.
