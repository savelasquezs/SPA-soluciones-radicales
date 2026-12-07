# Storyboard · Integraciones

- ID `integraciones-google-v1`
- Módulo **Configuración → Integraciones**
- Audiencia con rol activo Administrador

## Objetivo

Comprobar la autorización de la cuenta empresarial de Google y preparar una prueba controlada de Gmail. La sincronización de Calendar sucede después de guardar cambios en la agenda.

## Fuentes y datos

`src/views/IntegrationsView.vue` ofrece los estados **Pendiente**, **Autorización vencida** y **Conectada**. `src/services/integrationsService.ts` y `functions/api/app.ts` implementan el estado, la URL de autorización y el envío de prueba. `docs/product/service-scheduling.md` describe la sincronización de Calendar.

La grabación usa el portal real local con sesión de Administrador ficticia, cuenta empresarial de demostración y destinatario `pruebas@example.test`. El retorno OAuth y el envío se interceptan en Playwright. La cuenta visible como remitente en la interfaz pertenece al producto y no se inicia sesión ni se envía correo desde ella.

## Escenas

| Segmento | Estado inicial y acción | Estado final |
| --- | --- | --- |
| `intro` | Portada con el título Integraciones. | Portada estable. |
| `open` | En Configuración, señalar y abrir Integraciones. | Página Integraciones. |
| `status` | Señalar Autorización vencida y Volver a autorizar. | Estado y opción legibles. |
| `authorize` | Activar Volver a autorizar y volver con el retorno sintético. | Página Integraciones sin credenciales. |
| `connected` | Señalar Conectada y la cuenta configurada. | Estado Conectada visible. |
| `calendar` | Señalar la descripción de Gmail y Calendar. | Se conserva la pantalla. |
| `recipient` | Escribir el buzón ficticio en Destinatario. | Campo completo. |
| `message` | Señalar Asunto y escribir el mensaje de prueba. | Mensaje editable visible. |
| `send` | Pulsar Enviar prueba y comprobar el aviso. | Confirmación simulada. |
| `outro` | Mantener el cierre de la marca. | Cierre estable. |

La narración literal reside en `integrations.narration.json`. El subtítulo reproduce el mismo texto de cada segmento. La demostración no abre Google Calendar ni crea, modifica o envía eventos reales.
