# CV Studio

[![Release](https://img.shields.io/github/v/release/B4lla/CVStudio?label=release)](https://github.com/B4lla/CVStudio/releases)
[![Windows](https://img.shields.io/badge/plataforma-Windows%2011-1f6feb)](https://github.com/B4lla/CVStudio/releases/latest)

**CV Studio es una aplicación de escritorio para crear currículums, mantener tus datos en el equipo y exportarlos en formatos con propósitos distintos.** Incluye una plantilla visual de dos columnas, una salida lineal para lectura ATS y una exportación Europass con datos Candidate XML adjuntos.

[Descargar para Windows](https://github.com/B4lla/CVStudio/releases/latest) · [Ver todas las versiones](https://github.com/B4lla/CVStudio/releases) · [Guía de uso](DOCUMENTACION.html)

## Qué hace

- **Crea y organiza currículums.** La biblioteca permite crear, duplicar, buscar, archivar, recuperar y comparar versiones independientes. Puedes guardar un perfil base y reutilizar sus datos al crear otro CV.
- **Edita el contenido por secciones.** Añade experiencia, educación, habilidades, idiomas, proyectos y otras secciones; ordena sus elementos y decide qué campos aparecen en cada salida. La foto es opcional y se puede recortar.
- **Previsualiza y exporta PDF.** La vista previa se construye a partir del mismo PDF que se exporta, con paginación, extracción de texto y avisos para revisar el resultado.
- **Elige el formato según el uso.** Visual prioriza jerarquía tipográfica y lectura humana; ATS ofrece una columna de texto seleccionable y evita fotos y adjuntos; Europass reproduce la estructura de Template 4 y adjunta un XML Candidate 4.0. Europass no garantiza aceptación en el editor oficial ni certificación ATS.
- **Protege cambios y permite recuperación.** Guarda revisiones, borradores y copias de seguridad de la biblioteca. También puede importar proyectos `.cv` y recuperar PDFs propios exportados anteriormente.
- **Conecta herramientas de IA mediante MCP local.** Codex y Claude Code pueden leer secciones seleccionadas. La edición es opcional, se activa por CV y puede revocarse. CV Studio no incluye un modelo ni una API de IA.

## Por qué existe

Un único currículum necesita distintas presentaciones. Un diseño visual claro ayuda a una persona a recorrer el documento; una salida lineal facilita que los sistemas de selección extraigan el texto. Mantener ambas variantes dentro de la misma aplicación evita rehacer el contenido para cada formato y permite decidir qué datos compartir.

La aplicación guarda el trabajo localmente y no requiere una cuenta ni un servidor propio. La integración con IA es explícita: el usuario elige qué texto exponer a un cliente MCP y ese cliente determina el proveedor y el coste del modelo.

## Cómo funciona

La aplicación de escritorio combina una interfaz React con un backend Rust integrado en Tauri. Rust administra SQLite, migraciones, revisiones, copias, comandos de archivo y el servidor MCP por entrada/salida estándar. No hay un servicio web de CV Studio ni una base de datos remota.

| Parte | Responsabilidad |
| --- | --- |
| `src/core` | Modelo del CV, catálogo de secciones, validación, privacidad por campo, fechas, proyección y auditoría ATS. |
| `src/features` | Biblioteca, editor, previsualización, avisos, fotografía, revisiones, backups y panel MCP. |
| `src/storage` | Contrato de persistencia: IPC de Tauri en escritorio y `localStorage` en el modo web de desarrollo. |
| `src/pdf` | Maquetación, generación y lectura de PDFs, fuentes incrustadas, metadatos, adjuntos Europass y revisión estructural. |
| `src-tauri/src` | Comandos Rust, SQLite, migraciones, importación/exportación, backups y servidor MCP. |
| `tests` y `tools` | Pruebas de dominio, almacenamiento y PDFs; preflight y comparación de documentos de ejemplo. |

### Formatos PDF

- **Visual:** A4 en dos columnas. La banda lateral azul marino reúne foto opcional, datos de contacto, habilidades e idiomas; la columna principal contiene el nombre, el perfil y la trayectoria profesional. Usa Source Serif 4 y Noto Sans incrustadas.
- **ATS:** A4 en una columna, con texto seleccionable, orden de lectura revisable y sin imágenes ni adjuntos del programa. La auditoría comprueba texto y orden; no imita una puntuación comercial ni garantiza compatibilidad universal.
- **Europass:** salida independiente inspirada en Template 4, con Open Sans y XML Candidate 4.0 adjunto. Es interoperabilidad experimental; revisa los datos al importarlos en otros sistemas.

### MCP para creación y redacción asistida

El servidor MCP se ejecuta localmente por `stdio` y puede configurarse desde **Compartir con IA**. En solo lectura ofrece `cv_index` y `cv_read`; la edición directa añade `cv_create` y `cv_update` después de que el usuario autorice un CV concreto. Las lecturas se limitan a 1.200 caracteres por defecto y 2.400 como máximo; se exponen hasta diez secciones por consulta. `cv_create` crea secciones de los 17 tipos del editor, añade entradas, completa datos personales y campos vacíos, incorpora fechas parciales, enlaces, fotografía normalizada, visibilidad de nuevos campos y etiquetas, sin sustituir contenido existente. Cada lote se valida y guarda atómicamente como una revisión. `cv_update` se mantiene para cambios de redacción visibles en ATS. Si hay un borrador local o una revisión más reciente, hay que resolverlo antes de aplicar cambios. La autorización se puede revocar desde la aplicación.

Para construir un CV con Codex o Claude Code, crea y guarda primero un CV vacío, activa la edición directa y conecta el MCP. Consulta `cv_index` para obtener `revision` y `sectionId`; llama a `cv_create` con `personal`, `summary`, `links`, `sections`, `fillEntries`, `photo`, `personalVisibility`, `summaryVisibility` o `tags`. Las secciones nuevas omiten `sectionId`; para añadir a una existente indica su UUID. Las entradas usan `fields` según el tipo, por ejemplo `{"kind":"education","entries":[{"fields":{"qualification":"DAW","dates":{"start":{"year":2024},"current":true}}}]}`. Los campos con fechas admiten año, mes y día opcionales; no inventes valores. Las referencias con contacto requieren `permission: true`. La fotografía se puede aportar como data URL JPEG/PNG ya normalizada de hasta 1600 píxeles por lado (sin acceso a rutas de archivos). El recorte, la exportación y la gestión de biblioteca permanecen en la interfaz. Las conexiones antiguas de edición de texto se revocan al migrar; vuelve a autorizar el CV para conceder la capacidad ampliada. La conexión sigue limitada a un CV guardado; los campos privados no se devuelven al cliente.

El cliente de IA recibe el texto que el usuario le pide leer o editar. El modelo, la política de retención y el coste de tokens dependen de ese cliente y proveedor; no los controla CV Studio.

## Privacidad y límites

- La base de datos SQLite local **no está cifrada**. Las copias de seguridad tampoco están cifradas.
- Los proyectos `.cv`, los backups y las exportaciones visuales reimportables pueden contener información personal. El adjunto del PDF visual editable incluye los datos visibles seleccionados; desactívalo para exportar sin ese adjunto.
- La exportación ATS no contiene adjuntos del programa, pero el texto del propio CV puede seguir siendo personal.
- La aplicación no envía CV a un servicio remoto por sí sola. Al usar MCP, el cliente conectado puede compartir con su proveedor el texto que le autorices a leer.
- La salida Europass no está certificada por Europass. La compatibilidad con ATS comerciales y la accesibilidad PDF no están certificadas.
- No restaures copias ni importes documentos de origen desconocido. Revisa cada PDF antes de compartirlo.

## Descargar e instalar

Descarga el instalador NSIS desde [Releases](https://github.com/B4lla/CVStudio/releases). La versión actual es para Windows de 64 bits, se instala para el usuario actual y no está firmada. WebView2 debe estar instalado o disponible durante la instalación. Comprueba los avisos de Windows antes de ejecutarla.

Los datos de escritorio se guardan habitualmente en `%APPDATA%\local.cvstudio.app`. Haz una copia de seguridad antes de reinstalar o actualizar. El instalador no incluye tus CV ni sus backups.

## Desarrollo en Windows

### Requisitos

- Node.js 22 LTS y npm.
- Rust 1.94 o posterior con el toolchain MSVC.
- Microsoft C++ Build Tools.
- WebView2.

### Ejecutar

Desde la raíz del proyecto, en PowerShell:

```powershell
npm install
npm run tauri dev
```

Para desarrollar solo la interfaz:

```powershell
npm run dev
```

Abre `http://127.0.0.1:1420`. El modo web utiliza `localStorage` de desarrollo, no SQLite; la exportación nativa a carpetas solo está disponible en la aplicación Tauri. No uses ese almacenamiento como backup de datos reales.

### Comprobar y compilar

```powershell
npm run test:core
npm run test:schemas
npm run build
cd src-tauri
cargo check
```

Para crear el instalador Windows desde la raíz:

```powershell
npm run build:windows
```

El archivo NSIS se genera en `src-tauri/target/release/bundle/nsis/`. Para incluir el instalador de WebView2 en el paquete, usa `npm run build:windows:offline`.

### CI/CD y publicaciones

GitHub Actions compila automáticamente el instalador Windows x64 en cada cambio de `main`, y lo publica con su checksum SHA-256 en Releases. Las pull requests compilan sin publicar. Una etiqueta `vX.Y.Z` que coincida con la versión de `package.json` y `src-tauri/tauri.conf.json` publica una versión con esa etiqueta; las compilaciones de `main` usan etiquetas únicas `vX.Y.Z-build.<id>`. También se puede lanzar manualmente el workflow **Windows CI/CD** desde Actions.

## Documentación

La [guía de uso y privacidad](DOCUMENTACION.html) cubre los flujos principales, exportaciones, copias de seguridad y conexión MCP. Los informes técnicos y casos de prueba se encuentran en `docs/`, `tests/` y `examples/`.

## Licencia

Este repositorio no incluye un archivo de licencia. La publicación del código fuente no concede por sí sola permiso para reutilizarlo o redistribuirlo; consulta al propietario del proyecto.

#### Errores de guardado MCP
Si el servidor devuelve `REVISION_CONFLICT`, consulta `cv_index` y vuelve a intentar con la revisión actual. `INVALID_DOCUMENT` indica tipos, campos o límites del esquema incorrectos. `HISTORY_CONFLICT` o `REVISION_METADATA_CONFLICT` indican inconsistencias del almacenamiento: no se sobrescribe el historial; recupera el documento en CV Studio. `STORAGE_*` identifica la fase de guardado que falló sin revelar datos privados ni rutas locales. Un fallo revierte el lote completo.

#### CV vacío y conexiones existentes
Guarda el nuevo CV (revisión 1) y habilita la edición directa. El `.cvlink` es un token de autorización, no un bloqueo ni una instantánea del documento: puede reutilizarse durante todas sus revisiones. `cv_index` siempre consulta SQLite; si devuelve solo `profile`, crea las secciones con `cv_create`. Si `tools/list` no incluye `cv_create`, el cliente usa el servidor antiguo o una conexión de solo lectura. Cierra/reinicia Codex, abre la aplicación actualizada para migrar SQLite y copia de nuevo su configuración de edición. No borres SQLite ni el historial para corregir una revisión obsoleta.

#### Distribución y comprobación de contenido
La plantilla visual coloca certificaciones, cursos, habilidades e idiomas en la columna izquierda; experiencia, educación, proyectos y otras secciones en el cuerpo principal. Europass conserva la distribución de su plantilla independiente y ATS mantiene un único flujo textual. Las vistas previas visual y ATS se actualizan de forma independiente, pero la exportación conjunta exige que ambas sean válidas. Las pruebas cubren las 17 categorías, el contenido extraído y credenciales con URLs largas.

La compatibilidad XML de proyectos y certificados se conserva como `Others`, un registro por elemento (no se inventan elementos nativos del importador). Se emite `SectionsOrder` incluso si el CV solo contiene secciones personalizadas. Referencia técnica no oficial: [europass-cv, Stefano Zeppieri, CC BY 4.0](https://github.com/J0ker98/europass-cv/blob/main/docs/format.md). La aceptación real del importador oficial sigue sin certificarse. El editor indica cuando un elemento con contenido se omite por privacidad, permiso o ausencia de campos imprimibles.

#### Inspección MCP de campos y visibilidad
`cv_inspect` (solo conexión de edición) indica qué campos personales están rellenados sin revelar sus valores privados. Con `sectionId` lista los elementos compartidos, con `entryId` sus campos y salidas previstas, y con `field` devuelve el valor profesional tipado o fragmentos JSON paginados. Se excluyen referencias, contenido oculto en ATS y parámetros de URLs potencialmente privados. `cv_create` devuelve las salidas previstas de cada entrada nueva, admite completar componentes de fechas sin reemplazar los existentes y puede añadir el nombre estructurado si coincide con el nombre completo. Los valores no vacíos se mantienen protegidos frente a sobrescrituras.

#### Exportación Europass
El botón genera el PDF bajo demanda si no hay una vista previa actual; reutiliza la generación en curso, no exporta revisiones obsoletas y muestra errores concretos. El guardado usa publicación atómica mediante enlace duro cuando está disponible y creación exclusiva como alternativa para carpetas sin soporte de enlaces duros, sin sobrescribir archivos. Cancelar el diálogo no se considera un error.
