# Storyboard · Próximos por confirmar

- ID `servicios-proximos-confirmar-v1`
- Rol Administrador
- Pantalla **Servicios → Próximos por confirmar**

## Objetivo y evidencia

Registrar seguimiento de una propuesta, revisar el correo y agendar después de confirmar con el cliente. `docs/product/service-scheduling.md`, `UpcomingEditor.vue`, `UpcomingRecords.vue` y `e2e/admin-services.spec.ts` detallan las reglas y los controles.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `open` | Abrir la pestaña de próximos por confirmar. |
| `row` | Señalar fechas, contacto y una propuesta ficticia. |
| `follow-up` | Abrir el editor, elegir Contactado y un canal ficticio, agregar una nota. |
| `save-follow-up` | Confirmar y mostrar Contactado en la tabla. |
| `email` | Mostrar asunto, destinatario y texto predefinido, sin enviar. |
| `schedule` | Cerrar la vista previa y pulsar Agendar. |
| `confirm` | Asignar responsable, marcar la confirmación y guardar. |
| `result` | Comprobar que la propuesta sale de la preagenda y señalar Agenda. |
| `outro` | Cierre de marca. |

Se usan datos ficticios y respuestas locales. No se abre WhatsApp ni se envía correo o invitación.
