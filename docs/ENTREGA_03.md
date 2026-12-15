# Registro de desarrollo — Entrega 03 (v0.3.0)

Base: entrega 02. Plan original intacto. Se agrupan F02–F04, F08–F10 y controles de F12. El esquema SQLite pasa de 2 a 3; la nueva propiedad privada de foto es opcional en el modelo de documento 1. Se conserva el historial en `ENTREGA_01.md` y `ENTREGA_02.md`. Ninguna fase queda cerrada sin aceptación real.

| Fase | Desarrollo añadido | Pendiente principal |
|---|---|---|
| F01 | Versiones de app sincronizadas a 0.3.0 | Lockfiles, compilación real, referencia visual oficial |
| F02 | Migración v3, perfil persistente, validación estructural Rust extensa de modelo, secciones, campos, fechas, límites, UUID y foto; pruebas Rust de esquema | Ejecutar Rust y Zod, equivalencia exacta de ambas validaciones, límites acumulados y rendimiento |
| F03–F04 | Perfil base independiente, creación desde perfil, copia de resumen, datos y elementos individuales hacia sección compatible o nueva | Miniaturas, ordenación avanzada, operaciones masivas, arrastre de secciones, visibilidad por campo, relaciones deliberadas entre versiones |
| F05–F07 | Sin sustitución de plantilla; el nuevo dato de fotografía queda excluido de ambas proyecciones y del adjunto visual; se vuelve a sanear el adjunto importado | PDF real, golden, extracción ATS, fuentes, márgenes, consistencia de paginación, comparación con Europass |
| F08 | Recuperación textual conservadora de PDF con metadatos y encabezados propios cuando no existe hash ni adjunto. Revisión previa con texto, advertencias y borrador independiente. No se aplica fallback a adjuntos inválidos | Probar PDF real, segmentación de entradas y fechas, vista previa externa no importable, recuperación de temporales y autorización nativa de rutas |
| F09 | Fuente privada JPEG normalizada hasta 1600 px, ajustes persistentes, reedición, selección/arrastre/pegado, eliminación explícita de fuente, preflight JPG/PNG/WebP | Comprobar WebView2 y orientación, transparencias, rendimiento, sanitización de imágenes en backend, almacenamiento deduplicado |
| F10 | Backup SQLite v1–v3: esquema conocido, integridad, migración de copia provisional, validación de registros, copia previa y reemplazo transaccional; copias locales, listado y retención manual; intento de conservar borrador al cerrar ventana | Restauración por IPC real, backups grandes, ZIP, planificación automática, retención de revisiones/papelera, recuperación de cierre abrupto, coordinación multiinstancia |
| F11 | Etiquetas y avisos en nuevas pantallas, campo de pegado accesible por teclado | UI EN completa, accesibilidad real, foco y recorrido de teclado |
| F12 | Límites, validación backend, rechazo de esquema SQLite desconocido y triggers extra, restricción de purga a copias gestionadas manuales | Compilación, revisión de permisos y rutas, revisión de amenazas, instalador y aceptación integral |

## Decisiones de esta entrega

- Restauración de toda la biblioteca, no fusión. El archivo seleccionado se transmite por IPC (límite 32 MiB) y se prepara en un archivo privado temporal. Solo se admite el esquema físico exacto de las migraciones 001–003. Se verifica integridad y referencias, se migra la copia provisional y se validan los registros antes de mutar la base activa. Se crea primero un snapshot de seguridad; se copian columnas conocidas dentro de una transacción. No se ejecutan triggers extra ni se consulta automáticamente la ruta de un PDF guardada en el backup. El archivo seleccionado no se modifica.
- La retención manual conserva 1–30 copias ordinarias recientes de `appData/backups`; nunca purga las de seguridad previa, ni las externas ni el historial de revisiones. No es todavía un backup programado. La creación manual puede producir un archivo mayor que el límite de restauración: pendiente cambiar el transporte IPC a un mecanismo acotado y eficiente para archivos grandes. La concurrencia entre procesos no está resuelta.
- El perfil es una copia explícita del CV completo, incluidos campos ocultos y foto, con identidad independiente. No hay sincronización silenciosa. Las copias de secciones/elementos remapean IDs. La copia individual se realiza solo a tipos compatibles.
- La recuperación textual es deliberadamente parcial. Los metadatos no autentican un documento; si los encabezados y el nombre no se reconocen se rechaza la recuperación automática. Se reconoce correo/teléfono simples y encabezados ES/EN; se preserva el resto en bloques de texto personalizados, no se inventan empresas ni fechas ni límites de entradas. Cabecera no clasificada y referencias quedan ocultas hasta revisión. Las fotos y datos ocultos no son recuperables. Los PDF externos generales, OCR y reparación de PDF no están incluidos. La compatibilidad con los PDF efectivamente producidos por React PDF debe probarse.
- `photo.source` conserva una fuente JPEG reescalada, no el archivo original. Se guarda en el CV, revisiones, perfil, snapshots y `.cv` privados. El adjunto visual solo conserva `dataUrl` del recorte final visible; ATS sigue sin foto ni adjunto. Eliminar la fuente actual no purga copias históricas. Las versiones anteriores pueden rechazar `.cv` con esta propiedad adicional debido a su esquema estricto. Se mantiene la lectura de fotos anteriores válidas. Las cabeceras se comprueban antes de decodificar (JPEG con cabecera SOF dentro del primer MiB); no equivalen a validar completamente un fichero de imagen. El arrastre HTML requiere verificar la configuración WebView2.
- El cierre nativo intercepta cambios pendientes y operaciones activas. Si el usuario confirma cerrar, intenta guardar el último modelo válido como borrador antes de destruir la ventana. No conserva valores de fecha temporalmente inválidos y no protege de una terminación forzada o fallo de energía. Requiere validar evento y permiso Tauri reales.
- Rust valida la forma y límites de datos, pero aún no replica todas las reglas frontend de imagen, UUID, serialización y fechas. La restauración y las importaciones son para archivos propios y confiables, no una garantía de seguridad frente a archivos hostiles. La autorización de rutas de exportación sigue pendiente. El backend actual no se ha compilado.

## Validación efectuada

- 26/26 pruebas independientes Node superadas (8 nuevas): fuente privada excluida, perfil, copia individual, recuperación textual ES/EN y rechazos, cabeceras y límites de imagen.
- TypeScript estricto sin dependencias externas: catalog, model, projection, workflows, recovery, image-header y photo correctos. Análisis sintáctico de 19 archivos TS/TSX sin errores. No es compilación integral de React ni Zod.
- 4/4 pruebas SQLite en Python: migraciones 1→2→3, preservación de datos, esquema exacto de snapshot, restauración SQL y rollback ante fallo simulado, detección de trigger extra y consistencia WAL. Se reproduce la operación SQL del código Rust; no se ejecuta IPC.
- Se añadieron pruebas unitarias de Rust y Zod. En esta entrega quedaron pendientes su ejecución, la generación de PDF y la comprobación de las ventanas nativas.

## Siguiente bloque agrupado

1. Completar la localización de interfaz ES/EN y accesibilidad; ordenamiento y visibilidad por campo, edición masiva y relación deliberada entre versiones.
2. Mejorar recuperación textual con fechas/candidatos y preview para PDF no importables; mejorar registro y recuperación de temporales, exportación de proyectos sin archivo parcial y autorización de rutas.
3. Mejorar backup grande/ZIP, retención de historial y copias programadas, manejo multiinstancia y privacidad de assets deduplicados.
4. Fijar diseño visual y completar motor PDF, validación ATS y aceptación real. Preparar instalador cuando el entorno Windows lo permita.
