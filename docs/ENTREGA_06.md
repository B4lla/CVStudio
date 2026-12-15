# Registro de desarrollo — Entrega 06 (v0.6.0)

Base: Entrega 05 íntegra. Plan original intacto. Registros anteriores en `ENTREGA_01.md` a `ENTREGA_05.md`.

| Fase | Desarrollo de esta entrega | Pendiente principal |
|---|---|---|
| F02, F03, F04 | SQLite v4, fecha real de entrada en papelera, limpieza manual de 7–3650 días; alta transaccional de versión y promoción de principal, con revisiones | Pruebas nativas y tratamiento de grupos históricos incoherentes |
| F05–F06 | Normalización de saltos manuales antes del primer elemento visible; casos de proyección con 30 experiencias y texto largo | Referencia Europass exacta, render real, revisión de paginación y extracción independiente |
| F08 | Conservación de temporales tras fallo de publicación; verificación de exportaciones exige carpeta original seleccionada, comprobación de hash y archivo regular | Limpieza explícita de temporales, autorización de todas las rutas nativas |
| F10 | Migración y restauración de backups v1–v4; selector nativo de backup externo hasta 512 MiB sin transferencia de bytes por IPC | Backup ZIP, cifrado, prueba de restauración nativa |
| F11 | Traducción de controles de versiones, papelera, recuperación e importación parcial, backup externo | Mensajes dinámicos, avisos Rust, paneles secundarios, auditoría de accesibilidad |
| F01, F07, F09, F12 | Se conservan funcionalidades de E05 | Compilación, pruebas integrales, seguridad, distribución |

## Decisiones

- La papelera no se vacía automáticamente. Se requiere confirmación; se excluyen fechas desconocidas (registros de versiones antiguas), borradores y exportaciones incompletas. La limpieza elimina revisiones y registros de exportación, no archivos PDF externos. Una restauración desde papelera borra su fecha de entrada. El ajuste inicial es 90 días, editable por sesión. La eliminación puede dejar un grupo sin principal; es posible elegir otro.
- Crear una versión guarda el padre (solo si necesita grupo) y el hijo en una transacción. Promover el principal revisa conflictos, protege borradores y no cambia un principal en papelera; se debe restaurar o eliminar primero. La promoción modifica revisiones de los documentos afectados. El guardado normal rechaza duplicar el principal. El modo web de desarrollo utiliza una sola escritura de la biblioteca en localStorage, sin garantías entre pestañas.
- SQLite v4 usa tabla `trash_dates` con FK, no altera el formato documental 1. Los backups de v1–v3 se migran en staging sin inventar fechas; la restauración valida el esquema completo y conserva una copia previa. El nuevo selector de restauración se abre desde Rust y limita a 512 MiB; no admite ZIP ni archivos WAL externos sin consolidar. El camino anterior de importación por bytes sigue limitado a 32 MiB. No se ha compilado el selector. Referencia API: https://docs.rs/tauri-plugin-dialog/latest/tauri_plugin_dialog/struct.FileDialogBuilder.html.
- Si publicar el segundo PDF falla, no se revierte el primero borrándolo; se mantienen temporales verificables y registro fallido. No se sobrescriben archivos. La verificación de registros exige seleccionar la carpeta original y comprueba los hashes. Los temporales de recuperaciones completadas todavía requieren revisión/limpieza manual. Las rutas de exportación aún no están completamente autorizadas en backend.
- En Visual, el salto anterior al primer elemento visible mueve el encabezado con él. ATS no aplica saltos manuales. El ensayo largo comprueba proyección semántica, no la paginación PDF ni su aspecto. No se declara Europass oficial ni se cambia la versión de plantilla.

## Comprobaciones

- 41 pruebas Node de dominio; 11 pruebas Python de primitivas SQLite y archivos (no ejecutan Rust). TypeScript estricto del núcleo independiente y sintaxis TS/TSX de 25 archivos. No se ha compilado la aplicación completa: no hay Rust/cargo ni dependencias npm instaladas. No se han generado PDF reales ni instalador.
- Próximo bloque: backups ZIP con límites y validación, autorización de rutas, limpieza segura de temporales, pruebas de PDF reales, localización de avisos y paneles, distribución Windows. No se considera cumplido ningún criterio integral solo por pruebas independientes.
