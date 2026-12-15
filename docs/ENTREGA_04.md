# Registro de desarrollo — Entrega 04 (v0.4.0)

Base: Entrega 03 íntegra. Especificación original sin modificaciones en `PLAN_DESARROLLO.md`. Históricos en `ENTREGA_01.md` a `ENTREGA_03.md`.

## Desarrollo agrupado

| Fase | Cambios de esta entrega | Pendiente principal |
|---|---|---|
| F01 | Versiones de app sincronizadas a 0.4.0 | Lockfiles y prototipo real |
| F02 | Familia de CV y visibilidad por campo opcionales; validaciones paralelas Zod/Rust | Compilación y compatibilidad real de límites IPC |
| F03 | Filtros, orden, búsqueda sin acentos, tarjetas con foto, acciones rápidas, diálogo de versión relacionada | Elección de principal, miniaturas PDF, accesibilidad completa |
| F04 | Selección múltiple, visibilidad masiva, eliminación, arrastre de secciones/elementos, limpieza de saltos, edición de visibilidad por campo | Visibilidad granular de cabecera personal, pruebas de teclado y UI |
| F05–F06 | Proyecciones de campos filtradas, informe de auditoría textual ATS y avisos de contenido | Referencia visual Europass, fixtures y verificación real de fuentes/paginación/lectura |
| F07 | Indicador de auditoría en vista previa | Caché y rendimiento real |
| F08 | Confirmación ATS discrepante, adjunto saneado, recuperación de temporales por hash, proyecto con publicación no-clobber | Autorización nativa completa de rutas y tests de recuperación en Windows |
| F09 | Miniatura en biblioteca exclusivamente de foto visible | Pruebas reales de imagen y PDF |
| F10 | Retención manual de revisiones preservando snapshots | Backup ZIP/grande, programación, papelera por antigüedad |
| F11 | Alternativas de teclado para reordenar, controles etiquetados y mensajes | Localización completa ES/EN y auditoría accesible |
| F12 | Validación de nuevos campos y recuperación sin sobrescritura | Compilación, hardening, instalador y aceptación |

## Decisiones y límites

- Nuevos atributos opcionales `Entry.fieldVisibility` y `CvDocument.family`. No requieren nueva tabla SQLite ni migración física. Zod y Rust rechazan reglas que no correspondan al tipo de elemento y reglas sobre permiso de referencias. La fuente privada permanece íntegra en proyectos y snapshots locales. La proyección filtra antes de formatear títulos, fechas, textos y listas. Los adjuntos visuales eliminan valores ocultos y conservan solo restricciones ATS aplicables a datos visibles; remapean IDs, desvinculan familias y congelan orden visible. La posición relativa puede reflejar orden cronológico original, aunque una fecha se oculte.
- Crear versión es deliberado: crea grupo si no existe, persiste original y después copia independiente con idioma y objetivo. Los dos guardados no son transacción conjunta; si falla el segundo puede quedar grupo sin nueva versión. No sincroniza contenido ni traduce texto. Duplicación, perfil e importación desligan familia; aún no se puede reasignar principal.
- Las acciones rápidas de biblioteca rechazan cambios si hay borrador pendiente. El arrastre funciona dentro de cada sección para elementos y entre secciones para orden de secciones, no mueve elementos entre secciones distintas. Los botones siguen disponibles.
- Retención explícita: borra revisiones antiguas de un único CV y conserva revisión actual y snapshots independientes de exportación. No elimina datos de copias de seguridad existentes. No es borrado seguro del disco.
- Recuperación de exportaciones: usuario selecciona carpeta original; comprueba hash y cabecera de los finales existentes o temporales ausentes antes de publicar, nunca reemplaza ni borra archivos. Si falla la segunda publicación puede quedar un final recuperable; conserva temporales deliberadamente para revisión. Requiere enlaces duros (también para `.cv`); no es garantía ante modificaciones externas concurrentes, ni autorización de rutas a nivel de permisos nativos. No reconstruye PDF si faltan tanto final como temporal; permite volver a exportar desde CV. El proyecto se prepara y sincroniza antes de publicar; un cierre forzado puede dejar temporal privado.
- Auditoría ATS: compara texto extraído normalizado con bloques esperados en orden; no mide puntuación de reclutamiento, ni certifica compatibilidad con proveedores ATS. La comparación puede dar falsos positivos/negativos por normalización y fragmentación de PDF.
- No se cambia `schemaVersion:1` ni `user_version=3`; los documentos antiguos se leen sin campos nuevos. La compatibilidad hacia atrás (abrir documento nuevo con app antigua) no está garantizada.

## Verificación

- 33/33 pruebas de dominio Node (7 nuevas), incluido un caso que detectó filtrado incompleto de títulos/subtítulos y se corrigió antes de entrega.
- TypeScript estricto del núcleo independiente de dependencias externas: catalog, model, projection, workflows, organization, ats, recovery, image-header. Análisis sintáctico de 21 archivos TS/TSX de `src`.
- 6 pruebas Python: almacenamiento/migración (1), restauración (3) y mantenimiento (2). Las últimas reproducen SQL de retención y semántica de enlaces duros en este entorno; no ejecutan el comando Rust.
- Se añadieron pruebas Zod para los nuevos atributos. En esta entrega quedaron pendientes su ejecución, la compilación, la exportación PDF y la validación en Windows.

## Próximo bloque de desarrollo

1. Localización completa ES/EN de interfaz y mensajes, semántica accesible y visibilidad granular de datos de contacto.
2. Backups programados mientras la aplicación esté abierta, ZIP/archivos grandes, retención de papelera y protección multiinstancia.
3. Motor PDF: caché de generación, fixtures largos, maquetación estable, comprobación de recursos y privacidad; fijar referencia Europass.
4. Permisos de rutas nativas, pruebas completas de instalación y compatibilidad Windows, instalador, manual y licencias.
