# Storyboard · Informes técnicos

- ID `informes-tecnicos-v1`
- Rol Administrador para abrir y compartir. Acceso de lectura del destinatario
- **Servicios → Historial → Informe**

## Objetivo y evidencia

Abrir el informe, consultar evidencias y gráficos, identificar impresión, preparar envío y abrir un enlace público sintético. `docs/product/service-report.md` define PDF del navegador y enlace revocable de 90 días. El correo incorpora el QR generado por backend, no en la vista administrativa. `e2e/admin-service-report.spec.ts` prueba los dos informes y los controles.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `history` | Abrir Historial de Servicios y el Informe del registro finalizado. |
| `evidence` | Señalar evidencia del informe y ambas firmas ficticias. |
| `trends` | Mostrar tendencias de cumplimiento y capturas con valor de un punto. |
| `print` | Señalar Imprimir / Guardar PDF y activar el comando de impresión del navegador. |
| `send` | Abrir Enviar informe y mostrar opciones disponibles. |
| `access` | Explicar que el botón y el QR vienen en el correo, sin abrir Gmail. |
| `public` | Abrir el enlace público sintético y señalar Guardar PDF. |
| `outro` | Cierre de marca. |

No se envía correo ni se crea un enlace público real.
