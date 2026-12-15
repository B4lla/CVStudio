# Manual de usuario — CV Studio (desarrollo 0.6.0)

## Inicio y biblioteca

CV Studio trabaja localmente, sin cuenta ni servicio remoto. Instala y ejecuta la aplicación siguiendo el README; esta entrega todavía no es un binario validado. La biblioteca permite crear un CV vacío, duplicar otro, abrir una versión, filtrar, archivar, marcar favoritos y recuperar de la papelera. Las versiones relacionadas son copias independientes: no se traducen ni sincronizan automáticamente.

## Crear y editar un CV

1. Pulsa **Nuevo CV** y asigna un nombre interno.
2. Completa el nombre, el título profesional y los datos de contacto. El nombre es obligatorio para la exportación. Selecciona el idioma del documento; no modifica el idioma de la aplicación ni traduce tus textos.
3. Añade el resumen y las secciones que necesites. Puedes añadir, duplicar, eliminar y reordenar elementos. Las fechas aceptan AAAA, AAAA-MM o AAAA-MM-DD. Usa Actualidad si no hay fin.
4. Activa el autoguardado si lo deseas. **Guardar** crea una revisión; los borradores intentan proteger cambios ante cierres inesperados. Ctrl+S guarda; Ctrl+Z/Ctrl+Y deshacen y rehacen fuera de entradas de texto. Las revisiones se pueden cargar como cambios pendientes.
5. Puedes guardar un perfil profesional base o copiar datos desde otros currículums. Las copias no modifican el original.

## Privacidad y fotografía

Los controles Visible, Visual y ATS se aplican a secciones, elementos y campos. Desactivar un campo no borra el valor privado. Nombre y apellidos es obligatorio; dirección, nacionalidad, permiso de trabajo y fotografía nunca se incluyen en ATS. Los enlaces pueden activarse por variante. El resumen tiene visibilidad independiente. La foto se puede editar de nuevo desde la fuente privada normalizada; la fuente no se incrusta en el PDF.

## Vista previa y exportación

Selecciona Visual o ATS. El primero sigue una plantilla profesional fija estilo Europass, no oficial; el segundo usa una columna de texto. La paginación es automática. El visual admite saltos manuales y densidad normal o compacta. El visor ofrece zoom, navegación y texto extraído. Mientras el documento cambia, la vista no muestra una versión anterior como si fuera actual.

- **Exportar ambos PDF** elige la carpeta de destino. Se crean dos archivos; no se sobrescriben archivos existentes. Si la exportación se interrumpe, la biblioteca permite comprobar o recuperar temporales válidos por hash.
- **Visual reimportable** incrusta los datos visibles editables en el PDF visual. Desactiva esta opción si no quieres adjuntos en ninguno de los PDF. Los proyectos `.cv` incluyen también datos ocultos y son privados.
- La auditoría ATS compara bloques esperados y texto extraído, no simula un reclutador ni garantiza compatibilidad con ATS externos.

## Importación

Importa un proyecto `.cv` para recuperar el documento completo o un PDF propio. El registro local permite recuperar exactamente PDFs conocidos mediante hash. Si no hay registro ni adjunto, puede haber recuperación textual parcial de PDF propios reconocidos; revisa siempre los datos. No se garantiza importar PDF de terceros ni archivos Europass oficiales.

## Copias de seguridad

En la biblioteca abre **Copias de seguridad y restauración**. Las copias contienen toda la base SQLite, incluyendo fotos, historial, borradores y registros. No están cifradas. Guarda una copia externa en un medio protegido. Para activar copias automáticas, selecciona cada día, tres días o semana; funcionan únicamente con la aplicación abierta. No se borran automáticamente; la retención manual distingue las copias manuales, automáticas y de seguridad previa a restauraciones. Las últimas nunca se eliminan por esos controles.

Restaurar reemplaza toda la biblioteca previa confirmación y copia de seguridad. Las copias locales enumeradas se restauran directamente, hasta 512 MiB. El selector de archivo pequeño admite hasta 32 MiB. Usa **Restaurar SQLite o ZIP externo** para archivos de hasta 512 MiB descomprimidos. No abras backups de origen no confiable. La restauración y las escrituras nativas todavía deben validarse en Windows.

## Idiomas y accesibilidad

El selector Español/English afecta a los controles traducidos de la aplicación, independientemente del idioma del CV. Las traducciones de mensajes secundarios aún no están completas. Tab permite recorrer controles, las acciones de orden tienen botones como alternativa al arrastre y se muestra el foco del teclado. No se ha certificado WCAG ni la accesibilidad de PDF.

## Instalación, actualizaciones y datos

El instalador NSIS está configurado para Windows, por usuario, sin firma ni binario generado. El modo habitual requiere WebView2 instalado o internet durante su instalación; el modo offline incorpora el runtime de instalación en el paquete. Conserva una copia SQLite antes de actualizar/desinstalar. La BD y copias gestionadas se encuentran en el directorio de datos de la app (Windows: típicamente `%APPDATA%\local.cvstudio.app`). No borres ese directorio sin respaldo. La ubicación real de backups se muestra en los mensajes de la aplicación.

## Papelera y versiones (0.6.0)

En la vista Papelera elige la antigüedad y confirma la limpieza. Los CV anteriores a la migración sin fecha conocida no se borran por antigüedad. Los borradores y exportaciones pendientes también quedan protegidos. Para cambiar el CV principal usa **Establecer como principal** en la tarjeta de otra versión. Resuelve los borradores y restaura el principal si está en papelera.

Para restaurar un SQLite externo de hasta 512 MiB, abre Copias de seguridad y usa **Restaurar copia externa**. Se sustituye la biblioteca completa y se conserva una copia previa. Desde 0.7.0 se admiten también los ZIP de CV Studio, que contienen una sola copia SQLite. En exportaciones interrumpidas, selecciona la carpeta original y verifica los PDF existentes o recupera los ausentes; Los temporales coincidentes se intentan limpiar después de comprobar ambos PDF; no se sobrescriben los PDF finales.


## Exportación de ZIP (0.7.0)

En **Copias de seguridad y restauración**, usa **Exportar copia ZIP** para guardar una copia comprimida de la biblioteca en una carpeta elegida mediante diálogo nativo. No es un archivo cifrado. Para restaurarla, cierra el editor y selecciona **Restaurar SQLite o ZIP externo (hasta 512 MiB)**. El programa valida la copia y crea una copia de seguridad previa antes de sustituir la biblioteca. Solo se admite el formato ZIP de CV Studio; no carpetas ZIP arbitrarias. La restauración integral nativa aún debe probarse.

## Inspección interna de PDF (v0.8.0)

En la vista previa, abre Estructura interna del PDF. El modo Visual reimportable incluye JSON propio y Candidate XML experimental; desmárcalo para no incluir ninguno. ATS no incluye adjuntos ni enlaces activos. Las advertencias de extracción y fuentes requieren revisión. Los metadatos y SHA-256 no son firmas digitales.
