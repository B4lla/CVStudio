# Registro de desarrollo — Entrega 05 (v0.5.0)

Base: Entrega 04 íntegra. Plan original intacto. Histórico de entregas en `ENTREGA_01.md` a `ENTREGA_04.md`.

| Fase | Desarrollo de esta entrega | Pendiente principal |
|---|---|---|
| F01 | Configuración de compilación Windows y plugin de instancia única | Lockfiles y prueba integral de viabilidad |
| F02 | Visibilidad de campos personales, enlaces y resumen; validación Zod/Rust | Validación de IPC y límites reales |
| F03–F04 | Controles de privacidad, idioma de interfaz persistente y traducción de controles principales | Gestión atómica de familias, traducción secundaria, tests UI |
| F05–F06 | Fechas localizadas con precisión original, niveles de idioma nativo, privacidad de cabecera y resumen | Selección referencia Europass y validación real de paginación/ATS |
| F07 | Caché de una pareja de PDF en memoria, evita regeneración por revisión/fecha; vista antigua no exportable ni mostrada como actual | Mediciones y pruebas de generación/visor |
| F08 | Saneado de adjunto visual de cabecera y resumen; conservan restricciones ATS de datos visibles | Permisos nativos vinculados a selección de rutas, importación hostil |
| F09 | Se conserva comportamiento y privacidad anterior | Prueba real de imágenes |
| F10 | Backups automáticos opt-in (24/72/168 h mientras app abierta), retención manual separada, publicación de snapshot tras verificación, restauración local por streaming hasta 512 MiB | ZIP, restauración externa grande, papelera por antigüedad y prueba Windows |
| F11 | Catálogo de traducciones ES/EN, biblioteca, visor, editor, cabecera y controles de backups; foco visible, preferencias de movimiento reducido | Completar avisos/diálogos/paneles, auditoría accesible y Unicode |
| F12 | Plugin instancia única (registrado primero), NSIS por usuario, selector idioma instalador, configuración opcional WebView2 offline, manual | Compilación, firma, licencias, referencias, seguridad de rutas y pruebas AC |

## Decisiones y límites

- Las reglas opcionales `personal.fieldVisibility`, `personal.links[].visual/ats` y `summaryVisibility` mantienen esquema documental 1 y SQLite v3. Nombre siempre visible; los tres campos sensibles de cabecera siguen solo visual. Los datos ocultos se conservan en proyecto privado y snapshots, no se incorporan al adjunto visual. La copia de resumen conserva su regla. No garantizamos lectura de documentos nuevos en versiones antiguas.
- La caché conserva un único par de PDF y una clave de contenido en memoria del editor, no en disco. La clave incluye datos privados y modo editable, excluye únicamente revisión y fecha de actualización. Se elimina al salir o cambiar de documento. El render anterior no se presenta como actualizado; los cálculos ya iniciados no se pueden cancelar todavía. No hay medición de rendimiento.
- Programación desactivada por defecto, sin servicio del sistema ni autoinicio, revisión cada minuto y reintento tras cinco minutos de error. Se conserva la última fecha de éxito en preferencias locales. Retención exclusivamente manual con confirmación; nunca elimina copias de seguridad previas a restauración. Sin cifrado ni ZIP. Las copias gestionadas se publican tras `quick_check`, `foreign_key_check`, sincronización y enlace duro sin sobrescritura; requieren sistema de archivos compatible. Cierres forzados pueden dejar temporales privados. La restauración directa de copia gestionada lee por bloques con límite 512 MiB y utiliza el mismo esquema validado y transacción; no se amplía IPC de archivo externo (32 MiB). La operación puede requerir espacio adicional para staging y copia previa.
- Instancia única: se añade `tauri-plugin-single-instance = 2.5.5` y Rust mínimo 1.94 conforme a documentación actual; no se ha resuelto la dependencia ni comprobado su compatibilidad con el CLI anterior. Se enfoca la ventana existente, no se procesan argumentos de una segunda instancia. Configuración de NSIS por usuario (decisión reversible), español e inglés, modo estándar y configuración opcional offline (instalador más grande). No hay binario generado, firma ni publicación. Referencias: https://v2.tauri.app/plugin/single-instance/ y https://v2.tauri.app/distribute/windows-installer/.
- Idioma de interfaz independiente del documento, persistido en preferencias. Traduce controles principales, no todos los textos ni errores de Rust, confirmaciones, mensajes dinámicos y paneles secundarios. Las fechas PDF se localizan con precisión original y UTC; el editor conserva formato ISO de entrada. No traduce contenido escrito por el usuario. No se ha validado acceso por lector de pantalla ni contraste exhaustivo.

## Verificación

- 39 pruebas Node de dominio (6 nuevas): privacidad personal/adjunto, caché, programación, diccionario y fechas/niveles.
- TypeScript estricto del núcleo independiente de bibliotecas externas; análisis sintáctico de 25 TS/TSX de `src`.
- 8 pruebas Python de primitivas SQLite y archivos: 6 anteriores + publicación no-clobber y copia de 33 MiB por streaming. No ejecutan comandos Rust ni la aplicación.
- Se añaden casos Zod, pendientes de ejecución con dependencias. Sin compilador Rust/cargo ni dependencias npm instaladas, no se ejecuta Tauri, instalador ni generación de PDF. No se cierran criterios de aceptación integrales ni se fabrican lockfiles.

## Siguiente bloque

1. Retención de papelera por antigüedad y transacción para versiones relacionadas; elección de principal.
2. ZIP de backups con límites, restauración externa por flujo nativo autorizado, retención automática opcional y limpieza segura de temporales.
3. Terminar localización de avisos y paneles secundarios, teclado, contraste; fixtures de PDF visual/ATS largos y casos de privacidad.
4. Seleccionar referencia exacta Europass (sin marca oficial), licencias, pruebas de dependencias, rutas nativas, compilación Windows, instalador y matriz de aceptación.
