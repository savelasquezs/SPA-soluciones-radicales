# Gestión de usuarios · V1

**Objetivo:** autorizar una cuenta Google, asignar roles, registrar una credencial, editar, desactivar y reactivar un usuario sin borrar su historial.

**Auditoría de alcance:** develop `1633280e484bf22023ab662d7f37691e3e986f6f`. `src/views/UsersView.vue`, `src/services/usersService.ts`, `src/services/filesService.ts`, `src/helpers/users.ts`, `src/__tests__/UsersView.spec.ts`, `e2e/app.spec.ts`, `functions/api/index.spec.ts` y `docs/product/user-profile.md` confirman el flujo. Roles administrativos/técnicos, sin permisos individuales inventados. `tasks.md` conserva una comprobación real de R2 pendiente; este candidato utiliza rutas HTTP interceptadas, no acredita el almacenamiento real ni un despliegue productivo. El manual publicado no tiene todavía un capítulo específico de Usuarios; no se modifica Mintlify.

**Datos:** registros ficticios con correos `.test`, PDF sintético sin información personal. No iniciar OAuth real ni tocar Neon/R2. Tema oscuro estable. Portada y cierre compartidos. Formato 1920×1080, voz y subtítulo desde narración JSON.

| ID | Pantalla inicial | Acción/estado final | Narración literal | Duración objetivo |
|---|---|---|---|---|
| intro | Portada del manual. | Mantener portada. | Aprende a autorizar usuarios, asignar roles, registrar credenciales técnicas y controlar el acceso al sistema. | TTS + pausa 400 ms |
| navigate | Configuración con navegación principal. | Clic en Usuarios; esperar la lista. | En Administración, abre Usuarios para gestionar el acceso del equipo. | TTS + pausa 400 ms |
| list | Tabla de usuarios de demostración. | Señalar encabezados y una fila. | La lista muestra el correo Google, los roles, la credencial y el estado de cada usuario. | TTS + pausa 400 ms |
| new | Listado. | Abrir formulario. | Presiona Agregar usuario para autorizar a una nueva persona. | TTS + pausa 400 ms |
| name | Datos del usuario. | Escribir Técnica Demostración. | Registra el nombre completo de la persona. | TTS + pausa 400 ms |
| email | Datos del usuario. | Escribir tecnica@equipo.test. | Ingresa el correo de su cuenta Google. Aquí utilizamos un correo ficticio exclusivamente para la demostración. | TTS + pausa 400 ms |
| roles | Formulario. | Señalar ambos selectores. | En Acceso y roles, selecciona Administrador o Técnico según las funciones que tendrá la persona. | TTS + pausa 400 ms |
| tech | Formulario. | Comprobar ambos valores y apuntar. | Para este ejemplo, dejamos Técnico en Sí y Administrador en No. Cada usuario necesita al menos un rol. | TTS + pausa 400 ms |
| credential | Sección Certificado técnico. | Señalar y seleccionar PDF sintético mediante filechooser. | El certificado técnico es opcional. Puedes adjuntar un PDF, JPG o PNG desde Seleccionar archivo. | TTS + pausa 400 ms |
| issued | Formulario con PDF seleccionado. | Introducir 01/12/2026 por segmentos. | Si adjuntas un certificado, registra su fecha de emisión. | TTS + pausa 400 ms |
| expiry | Formulario con fecha de emisión. | Introducir 01/12/2027 por segmentos. | Indica también la fecha de vencimiento. No puede ser anterior a la emisión. | TTS + pausa 400 ms |
| create | Formulario completo. | Clic y comprobar creación. | Presiona Crear usuario para guardar los datos y autorizar la cuenta. | TTS + pausa 400 ms |
| created | Listado actualizado. | Señalar fila creada y comprobar estado. | El nuevo usuario aparece como Activo. La credencial vigente se identifica en su propia columna. | TTS + pausa 400 ms |
| linked | Listado. | Abrir edición de cuenta vinculada y comprobar correo deshabilitado. | El correo de una cuenta ya vinculada a Google no se puede modificar desde esta pantalla. | TTS + pausa 400 ms |
| edit | Listado. | Cerrar edición sin cambios y abrir usuario recién creado. | Para cambiar los datos o los roles de otro usuario, abre su acción Editar. | TTS + pausa 400 ms |
| dual | Edición de usuario. | Cambiar selector administrador. | Si también necesitas darle funciones administrativas, cambia Administrador a Sí. Conserva el rol Técnico si sigue siendo necesario. | TTS + pausa 400 ms |
| current-cert | Edición con credencial existente. | Señalar certificado y botón, sin abrir pestaña. | El certificado actual se conserva si no adjuntas otro archivo. Desde Ver certificado puedes consultarlo. | TTS + pausa 400 ms |
| save | Formulario editado. | Guardar y comprobar ambas etiquetas. | Presiona Guardar cambios. La lista refleja los roles actualizados. | TTS + pausa 400 ms |
| deactivate | Listado. | Abrir edición y cambiar Estado. | Para retirar el acceso, edita el usuario y cambia Estado a Inactivo. | TTS + pausa 400 ms |
| confirm | Edición inactiva. | Guardar, comprobar diálogo y confirmar. | Guarda los cambios y confirma Desactivar. El usuario pierde el acceso, pero conserva su historial. | TTS + pausa 400 ms |
| inactive | Listado actualizado. | Señalar estado y abrir edición. | El registro sigue en la lista con el estado Inactivo. Si necesita volver, puedes editarlo y cambiar el estado a Activo. | TTS + pausa 400 ms |
| reactivate | Edición. | Cambiar Estado, guardar y comprobar fila. | Selecciona Activo y guarda los cambios para volver a autorizar su ingreso. | TTS + pausa 400 ms |
| outro | Cierre. | Mantener cierre. | Ya sabes cómo autorizar, editar y desactivar usuarios sin eliminar el historial del equipo. | TTS + pausa 400 ms |

**Aprobación:** verificar cada estado mostrado y coincidencia literal de voz/subtítulo; revisar reproducción 1×, 0.5×, sin audio y pantalla completa. Generación no implica publicación. No afirmar que el certificado se cargó en R2 real; el fixture reproduce la respuesta autorizada.
