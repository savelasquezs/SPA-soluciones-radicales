# Storyboard · Áreas y plantillas V1

**Objetivo:** Crear, editar, desactivar y reactivar plantillas; gestionar áreas individuales y copiar plantillas a sedes nuevas y existentes.

**Evidencia:** docs/product/area-templates.md; AreaTemplatesView.vue; AreaTemplateForm.vue; AreaForm.vue; SiteDetailView.vue; e2e/area-templates.spec.ts; functions/api/areaTemplates.spec.ts. No hay borrado físico de plantillas. Eliminar áreas depende de su historial. Las plantillas son una copia inicial, no un vínculo. API simulada, sin Neon real.

**Datos:** Restaurante Demo, Sede Centro Demo, Cocina, Patio, Bodega. Todos ficticios.

| ID | Pantalla inicial | Acción / estado final | Narración literal |
|---|---|---|---|
| intro | Portada | Mantener portada | En este video aprenderás a organizar las áreas de una sede y reutilizar plantillas. |
| catalog | Listado de plantillas | Señalar encabezado | En Configuración, abre Plantillas de áreas. Aquí encuentras los conjuntos reutilizables. |
| new | Listado | Abrir formulario | Selecciona Nueva plantilla para crear una distribución. |
| name | Nueva plantilla | Escribir nombre | Asigna un nombre que permita identificar la distribución. |
| global | Formulario | Señalar disponibilidad global | Una plantilla global está disponible para todos los clientes de tipo Negocio. |
| private | Formulario | Seleccionar privada y cliente | Una plantilla privada solo está disponible para el cliente que selecciones. |
| area | Formulario privado | Registrar Cocina | Escribe el nombre de la primera área, por ejemplo, Cocina. |
| add | Formulario | Añadir segunda fila | Con Agregar puedes incluir más áreas en la misma plantilla. |
| outdoor | Segunda fila | Registrar Patio exterior | Escribe Patio y marca Exterior para clasificar el área perimetral. |
| save | Formulario completo | Guardar plantilla privada | Selecciona Crear plantilla para guardar la distribución. |
| edit | Listado | Abrir edición | Puedes editar una plantilla desde su nombre o desde la acción Editar. |
| edit-save | Edición | Renombrar y guardar | Modifica el nombre o las áreas y selecciona Guardar cambios. |
| deactivate | Listado | Abrir confirmación | Desactivar retira la plantilla de las opciones disponibles sin cambiar las áreas de las sedes. |
| confirm | Confirmación | Confirmar y abrir Inactivas | Confirma la desactivación. La plantilla aparecerá en Inactivas. |
| reactivate | Inactivas | Reactivar | Si necesitas reutilizarla, selecciona Reactivar y confirma. |
| site | Detalle Sede | Abrir Áreas | En una sede existente, abre la pestaña Áreas para gestionar su distribución. |
| apply | Áreas | Abrir diálogo | Selecciona Aplicar plantilla para copiar las áreas faltantes. |
| select | Diálogo | Elegir Restaurante estándar | Escoge una plantilla activa, global o privada de este cliente. |
| copy | Diálogo | Aplicar y verificar | Selecciona Aplicar. Cocina ya existe, así que solo se añade Patio. |
| repeat | Áreas | Repetir y verificar | Puedes aplicar nuevamente la plantilla sin duplicar áreas ni modificar su historial. |
| manual | Áreas | Abrir formulario de área | También puedes crear una sola área con Agregar Área. |
| manual-name | Formulario | Registrar Bodega interior | Escribe el nombre y marca Zona exterior o perimetral únicamente si corresponde. |
| manual-save | Formulario | Guardar y verificar | Guarda con Agregar Área y comprueba que aparezca en la lista. |
| area-edit | Áreas | Abrir edición Bodega | Con Editar puedes corregir el nombre de un área de la sede sin alterar la plantilla. |
| area-save | Editar Área | Renombrar Bodega auxiliar | Realiza el cambio y selecciona Guardar cambios. |
| area-delete | Áreas | Mostrar confirmación | Eliminar solo borra un área si no tiene historial ni dependencias. |
| delete-confirm | Confirmación | Señalar mensaje; cancelar | Si tiene dependencias, el sistema ofrece desactivarla para conservar su historial. |
| delete-empty | Áreas | Eliminar Bodega auxiliar | En este ejemplo, el área no tiene dependencias. Confirma Eliminar para retirarla. |
| new-site | Detalle Cliente | Abrir Crear Sede | También puedes seleccionar una plantilla al crear una sede desde el cliente. |
| site-fields | Crear Sede | Llenar datos sintéticos | Completa los datos de la nueva sede y su contacto principal. |
| site-template | Crear Sede | Seleccionar plantilla | En Plantilla de áreas, selecciona la distribución que quieres copiar. |
| site-save | Crear Sede | Crear y verificar solicitud | Al crear la sede, la plantilla se copia junto con sus áreas. |
| outro | Cierre | Mantener cierre | Ahora sabes cómo administrar áreas y reutilizar plantillas sin duplicar información. |

**Validación:** flujo Playwright, render 1080p H.264/AAC, timeline y audio. Revisión editorial manual antes de publicar.
