# Storyboard · Gestión de certificados

- ID `certificados-gestion-v1`
- Rol Administrador
- **Configuración → Certificados**

## Objetivo y evidencia

Configurar plantillas Word por tipo, verificar las variables, probar un PDF y generar o regenerar para un servicio elegible. `docs/product/certificates.md` describe vigencia y envío. `e2e/certificates.spec.ts` cubre los componentes, respuestas y confirmaciones.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `templates` | Mostrar las plantillas Establecimiento y Vehículo. |
| `variables` | Mostrar las variables disponibles según el tipo. |
| `word` | Cargar un DOCX ficticio y guardar. |
| `preview` | Abrir la prueba PDF sin validez. |
| `select` | Elegir Negocio, Sede y servicio finalizado. |
| `generate` | Generar PDF y verificar el listado de documentos. |
| `replace` | Confirmar una regeneración y conservar fechas. |
| `send` | Abrir confirmación del envío sin iniciar Gmail. |
| `outro` | Cierre de marca. |

Se usa Word y PDF de demostración locales. La cuenta empresarial de Google debe estar autorizada en un entorno real para habilitar el conversor. No se emiten certificados ni correos reales.
