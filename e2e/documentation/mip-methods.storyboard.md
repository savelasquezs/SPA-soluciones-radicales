# Métodos de aplicación — mip-metodos-aplicacion-v1

Objetivo: administrar métodos auxiliares y asociar uno o varios a productos. Solo rol Administrador. Datos ficticios, API interceptada, sin operaciones reales. Base auditada: 1633280e484bf22023ab662d7f37691e3e986f6f. El capítulo de Productos ya explica su alta completa; aquí solo se edita la relación.

| Escena | Narración literal | Acción y estado final |
|---|---|---|
| intro | Aprende a administrar los métodos de aplicación y asociarlos a los productos del catálogo MIP. | Portada |
| catalog | Desde Configuración, abre Catálogos MIP. | Entrar en Catálogos MIP |
| methods | En Productos, selecciona Métodos de aplicación para abrir su catálogo auxiliar. | Abrir diálogo de métodos |
| list | Aquí puedes consultar los métodos activos e inactivos. Cada método tiene un nombre y un estado. | Señalar las pestañas y la fila de Aspersión |
| new | Selecciona Nuevo método. | Abrir formulario |
| name | Escribe un nombre que permita reconocer la técnica de aplicación. Usaremos un ejemplo ficticio. | Escribir Método de demostración |
| create | Selecciona Crear método para guardarlo. | Guardar y comprobar fila |
| created | El método aparece en Activos y ya está disponible para asociarlo a productos. | Mostrar fila nueva |
| edit | Selecciona Editar para actualizar su nombre. | Abrir edición |
| rename | Modifica el nombre del método. | Escribir Aplicación de demostración |
| save | Selecciona Guardar cambios. El nombre se actualiza en el catálogo. | Guardar edición y comprobar fila |
| deactivate | Si el método deja de utilizarse, selecciona Desactivar. Las referencias existentes se conservan. | Abrir confirmación |
| confirm-off | Confirma la desactivación para impedir nuevas selecciones. | Confirmar |
| inactive | En Inactivos puedes localizar los métodos retirados del uso habitual. | Cambiar a Inactivos |
| reactivate | Para recuperar un método, selecciona Reactivar. | Abrir confirmación de reactivación |
| confirm-on | Confirma la reactivación y consulta nuevamente los métodos activos. | Confirmar y cambiar a Activos |
| delete-rule | Eliminar solo se utiliza si el método no tiene referencias ni historial. En este ejemplo lo conservaremos. | Señalar acción Eliminar sin ejecutarla |
| return | Cierra el catálogo auxiliar para regresar a Productos. | Cerrar diálogo |
| product | Abre la edición de un producto para configurar sus métodos de aplicación. | Editar Producto de prueba |
| picker | Abre Métodos de aplicación. Un producto puede tener más de un método asociado. | Abrir selector y mantenerlo visible |
| select | Selecciona el método que acabas de crear, manteniendo también el método existente. | Seleccionar Aplicación de demostración |
| save-product | Cierra el selector y guarda los cambios del producto. | Cerrar selector y guardar |
| result | La columna Métodos muestra las técnicas asociadas al producto. | Verificar ambas asociaciones |
| outro | Ya puedes administrar métodos y asociarlos a los productos sin perder sus referencias históricas. | Cierre |

Validación: alta, edición, desactivación, reactivación y asociación persistida en fixture; comprobar que ambos métodos aparecen en la fila de producto. Portada y cierre compartidos, subtítulos literales, cursor visible, 1080p. Revisión editorial pendiente.
