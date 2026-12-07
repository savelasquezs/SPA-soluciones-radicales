# Storyboard · Actualización de gestión de sedes

- ID `clientes-sedes-v2`
- Rol Administrador
- Ruta **Clientes → Negocio → Sede**

## Objetivo y evidencia

Actualizar una Sede existente y consultar su nuevo historial contextual. La captura se centra en el resumen, el botón Editar Sede, el guardado y los filtros de historial. `SiteDetailView.vue`, `SiteForm.vue` y `e2e/site-insights.spec.ts` reflejan la ficha vigente. El tutorial de Sedes V1 cubre creación y alta inicial; Áreas y plantillas y Gestión de vehículos ya cubren sus respectivos formularios.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `summary` | Mostrar el resumen de la Sede ficticia. |
| `edit` | Abrir Editar Sede en la cabecera y señalar el bloque de contacto. |
| `operation` | Ajustar periodicidad y duración en el formulario. |
| `save` | Guardar y verificar el resumen actualizado. |
| `history` | Consultar historial y filtrar servicios finalizados. |
| `related` | Señalar las pestañas relacionadas sin volver a enseñar sus flujos. |
| `outro` | Cierre de marca. |

Las mutaciones de la sede se interceptan localmente en Playwright.
