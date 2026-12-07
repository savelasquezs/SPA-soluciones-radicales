# Storyboard · Primeros pasos V1

**Salida:** `inicio-primeros-pasos-v1.mp4`

## Objetivo
Al terminar el video, el usuario podrá reconocer la pantalla de acceso, elegir el rol disponible, identificar el resumen y la navegación correspondientes, ajustar el tema y editar su perfil.

## Evidencia funcional
- `src/views/LoginView.vue`, `RoleSelectionView.vue`, `DashboardView.vue`, `TechnicianDashboardView.vue`, `ProfileView.vue` y `src/components/layout/AccountMenu.vue`.
- Flujos comprobables mediante `e2e/app.spec.ts`, `e2e/profile.spec.ts`, `e2e/dashboard.spec.ts` y `e2e/technician-dashboard.spec.ts`.
- La autenticación externa no se ejecuta: se muestra la pantalla real de acceso y se continúa con una sesión sintética que representa el retorno de Google. El cambio de rol y el guardado de perfil recorren la interfaz real con API simulada.

## Datos sintéticos
Ana Demostración, ana@solucionesradicales.test, celular 300 555 0198. Usuario con ambos roles. Indicadores y fechas ficticios. No se consultan Neon, Google ni R2 reales.

## Escenas

| ID | Pantalla inicial | Acción y estado final | Narración literal |
|---|---|---|---|
| intro | Portada de marca. | Mantener título y subtítulo. | En este video aprenderás a ingresar a Soluciones Radicales, reconocer tu espacio de trabajo y administrar tu perfil. |
| login | Pantalla real de acceso, sin sesión. | Señalar el botón; no usar una cuenta real. | Ingresa con Continuar con Google. Debes usar una cuenta previamente autorizada y activa. |
| another-account | Pantalla de acceso. | Señalar Elegir otra cuenta. | Si Google tiene otra cuenta abierta, utiliza Elegir otra cuenta para seleccionar la correcta. |
| roles | Selección de rol tras retorno simulado de Google. | Señalar ambos roles sin avanzar. | Después de iniciar sesión, si tienes los dos roles, elige cómo vas a trabajar. Los permisos dependen del rol activo. |
| choose-admin | Selección de rol. | Clic en Administrador; esperar el Resumen. | Selecciona Administrador para acceder al resumen general de la operación. |
| summary | Resumen cargado. | Señalar indicadores y estadísticas. | El Resumen administrativo reúne los indicadores de servicios, cartera, cumplimiento MIP y alertas. |
| period | Resumen administrativo. | Cambiar Período a siete días. | Puedes cambiar el período de consulta desde el selector superior. |
| navigation | Resumen y barra lateral. | Señalar los tres grupos de navegación. | El menú principal agrupa Operación, Gestión y Administración. Desde aquí puedes acceder a los módulos disponibles para tu rol. |
| account-menu | Resumen administrativo. | Abrir menú de cuenta. | Abre el menú de tu cuenta desde tu nombre para consultar el perfil y las opciones de sesión. |
| appearance | Resumen, menú de cuenta cerrado. | Señalar el selector Apariencia de la cabecera de escritorio y cambiar a Claro. | En Apariencia puedes elegir el tema Claro, Oscuro o el del Sistema. |
| restore-theme | Resumen en claro. | Restaurar Oscuro desde la cabecera. | Tu preferencia visual se aplica inmediatamente. Puedes volver al tema Oscuro cuando quieras. |
| open-profile | Menú de cuenta abierto. | Abrir Mi perfil. | Selecciona Mi perfil para consultar y actualizar tus datos personales. |
| profile-data | Mi perfil cargado. | Señalar los datos y escribir celular ficticio. | En Información personal puedes modificar tu nombre y celular. Aquí vamos a registrar un celular de demostración. |
| save-profile | Formulario modificado. | Guardar y comprobar confirmación. | Presiona Guardar datos para confirmar los cambios. El sistema te informa si se guardaron correctamente. |
| profile-photo | Mi perfil. | Señalar sección Fotografía, sin subir archivos. | En Fotografía puedes seleccionar una nueva imagen o mantener la de tu cuenta de Google. |
| profile-google | Mi perfil. | Señalar Cuenta Google y Cambiar cuenta de Google. | La sección Cuenta Google muestra el correo vinculado. Cambiarlo exige verificar la nueva cuenta. |
| profile-credential | Mi perfil con ambos roles. | Señalar Credencial técnica. | Si tienes el rol Técnico, también puedes administrar tu credencial técnica desde tu perfil. |
| switch-role | Mi perfil. | Abrir cuenta antes de narrar y seleccionar Técnico. | Si tienes ambos roles, abre el menú de cuenta y selecciona Técnico para cambiar tu espacio de trabajo. |
| technician-summary | Mi resumen cargado. | Señalar indicadores personales. | Mi resumen muestra tus propios servicios e indicadores de actividad técnica. No es el resumen general de administración. |
| technician-menu | Mi resumen. | Señalar los enlaces de navegación. | En el menú del Técnico encontrarás Agenda, Mis servicios y Mi caja, según los permisos de ese rol. |
| session-options | Menú de cuenta abierto. | Señalar ambas opciones sin cambiar cuenta ni cerrar sesión real. | Cuando necesites usar otro usuario, selecciona Cambiar cuenta. Al terminar tu trabajo, utiliza Cerrar sesión. |
| outro | Cierre de marca. | Mantener cierre. | Ahora sabes cómo ingresar, elegir tu rol, consultar tu resumen y mantener tu perfil en Soluciones Radicales. |

Duración: definida por TTS de cada segmento, con pausas visuales; objetivo aproximado 2–3 minutos.

## Control de calidad
- [ ] Mostrar únicamente los controles reales y roles disponibles.
- [ ] Confirmar resultado de guardado y cambio al resumen del Técnico.
- [ ] Voz y subtítulos idénticos y acciones sincronizadas.
- [ ] Revisar MP4 1920×1080, H.264/AAC, portada, cierre y legibilidad.
- [ ] No publicar en R2/Mintlify antes de aprobación explícita.
