# Registro de desarrollo — Entrega 07 (v0.7.0)

Base: Entrega 06. El plan original no se modifica. Historial: `ENTREGA_01.md` a `ENTREGA_06.md`.

| Fase | Desarrollo incorporado | Pendiente |
|---|---|---|
| F05–F06 | Tokens fijos para A4; etiquetas de contacto localizadas en visual, fecha diferenciada de organización, compactación del interlineado sin reducir cuerpo; ATS conserva texto lineal | Selección de referencia concreta del editor Europass oficial y aprobación visual real; no se declara conformidad oficial |
| F07 | Cola serial de generación con descarte de trabajos obsoletos antes de iniciarlos; no se regenera por revisión SQLite; límite de 100 páginas en inspección y control temprano de 25 MiB | Medir memoria/tiempo real; la tarea que ya está renderizando no se cancela internamente |
| F08/F12 | Selección nativa dentro de cada comando Rust para PDF, .cv, backup externo y reconciliación; permisos WebView de selección eliminados; bloqueo de BD durante publicación; limpieza de temporales verificados después de confirmar ambos PDF | Compilar e integrar en Windows; no protege frente a un atacante local que sustituya archivos entre comprobación y escritura (TOCTOU), no se limpia una carpeta arbitraria |
| F10 | ZIP comprimido con entrada fija `cvstudio.sqlite3`; límite 512 MiB de datos descomprimidos, 513 MiB de contenedor externo; validación de tipo/nombre/tamaño, sin extracción de rutas, importación por selector nativo y restauración previa existente. Backup SQLite externo usa publicación no-clobber validada | Cifrado, pruebas nativas del ZIP, auditoría de librería y lockfiles; las copias automáticas siguen siendo SQLite |
| F11 | Traducción del editor de fotografía, etiquetas de contacto y nuevos controles de copia | Mensajes dinámicos y backend no completamente localizados; auditoría de accesibilidad |
| F01/F02/F03/F04/F09 | Funcionalidades previas conservadas; esquema de documento 1 y SQLite v4 sin cambios | Compilación y aceptación end-to-end |

## Decisiones y límites

- El estilo propio se identifica como `europass-style-v1` porque aún no ha sido publicado un formato estable; se respetan los requisitos de la sección 5 del plan, no se emplean marcas oficiales. No se ha seleccionado una captura del editor oficial ni se afirma equivalencia exacta. La versión ATS no incorpora etiquetas de contacto, fecha separada, foto ni cabeceras/pies gráficos.
- ZIP: formato simple, no cifrado, basado en `zip = 8.6.0` con solo soporte de deflate mediante zlib-rs además de stored. El archivo interno no controla ninguna ruta de escritura: se copia por bloques a staging fijo y se valida como SQLite con el procedimiento existente. Se comprueba tamaño declarado y real, cabecera, CRC de lectura de la librería y después esquema e integridad SQLite. La publicación externa requiere enlaces duros, no sobrescribe. No se promete soporte de ZIP genéricos, cifrados ni multipartes. No se ha ejecutado Rust; resolución efectiva de dependencias y auditoría quedan abiertas. Referencias de API: https://docs.rs/crate/zip/8.6.0/features y https://docs.rs/tauri-plugin-dialog/latest/tauri_plugin_dialog/struct.FileDialogBuilder.html.
- No se aceptan rutas de escritura directamente por IPC en los comandos registrados de exportación o backup. La confirmación del diálogo nativo se exige por operación y cancelar no produce un aviso de éxito. La importación por bytes de archivos seleccionados en el navegador sigue limitada a 32 MiB para SQLite. La recuperación de PDF exige seleccionar la carpeta original y no modifica archivos finales existentes. Solo se intenta eliminar temporales exactos asociados al registro y que coinciden con el SHA-256; si falla el borrado se conservan. Los avisos descartados y temporales de cierres abruptos sin registro requieren intervención manual. No hay barrido de carpetas ni eliminación de archivos ajenos.
- La cola limita las generaciones a una por vez y descarta las obsoletas que no han empezado. Un PDF antiguo nunca se marca vigente si cambia el contenido. No hay benchmarks reales.

## Comprobaciones ejecutadas

- 46/46 pruebas Node de dominio (5 nuevas), 13/13 pruebas Python de primitivas SQLite y archivos (2 nuevas; no ejecutan Rust). TypeScript estricto del núcleo independiente y sintaxis TS/TSX de 26 archivos fuente.
- Incluye tres pruebas unitarias Rust nuevas de ZIP y un banco de integración PDF en `tests/pdf-fixtures.html` (tres casos: ES/EN y privacidad, multipágina, salto manual). **No ejecutados** por falta de Rust/cargo y dependencias npm instaladas. No se ha compilado Tauri ni generado PDFs o instalador reales.

## Prioridades restantes

1. Fijar referencia oficial de Europass y verificar render real con fixtures; comprobar fuentes, Unicode, extracción y paginación con extractor independiente.
2. Compilar y resolver errores nativos, probar IPC, diálogos, restauración ZIP/SQLite, rutas NTFS y recuperación ante fallos reales.
3. Completar traducciones y accesibilidad; preparar lockfiles, auditoría de dependencias y distribución/instalador Windows.
4. Decidir si se requiere cifrado de backups y política de limpieza de temporales huérfanos (sin eliminación automática insegura).
