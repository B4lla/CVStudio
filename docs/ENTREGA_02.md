# Registro de desarrollo — Entrega 02 (v0.2.0)

Base: entrega 01, plan 1.1. Agrupación F02–F11; no se declara cerrada ninguna fase sin aceptación integral. El esquema del documento sigue en 1, el de SQLite pasa de 1 a 2.

| Fase | Cambios de esta entrega | Pendiente principal |
|---|---|---|
| F01 | Se conserva arquitectura y plan original | Dependencias, lockfiles, ejecución real y referencia visual oficial |
| F02 | Migración 002, contratos de proyecto, comprobación de intervalos de fecha parcial y SHA-256, validación básica IPC compartida | Validación Rust exhaustiva, tipos completos, pruebas Zod |
| F03–F04 | Reutilizar datos personales y secciones completas, nuevos IDs, visibilidad visual/ATS por sección y elemento, saltos visuales | Copia individual conectada a UI, perfil base persistente, miniaturas, drag-and-drop, visibilidad por campo |
| F05–F07 | Cabecera de continuación visual, saltos manuales de página, preservación de saltos válidos en adjunto | Generar e inspeccionar PDF real, golden, fuentes, verificar layout y extracción ATS |
| F08 | Exportaciones registradas con snapshot y SHA-256 calculado en Rust; importación de PDF por hash; `.cv` JSON versionado; journal persistente y reconciliación por hash de ambos PDF finales | Recuperación textual ATS sin índice, selección de rutas autorizada por backend, resolución de colisiones avanzada, restauración de temporales |
| F09 | Recorte 440×540, controles de giro/zoom/desplazamiento/brillo/contraste, WebP, preview y aplicar/cancelar | Límites antes de decodificar, arrastrar/pegar, fuente normalizada persistente para reedición; verificar Canvas/WebView2 y privacidad PDF |
| F10 | Autoguardado 1,8 s configurable, borrador independiente 350 ms, recuperación optimista, copia consistente SQLite VACUUM INTO y quick_check | Restauración segura integrada, backup programado y ZIP, retención, protección cierre nativa, conflictos simultáneos de borradores |
| F11 | Etiquetas de controles, advertencias, bloqueo ante fechas inválidas | UI EN completa, accesibilidad y teclado real |
| F12 | Pruebas independientes ampliadas, migración y backup SQL | Compilar, revisar permisos IPC y rutas, instalador y matriz de aceptación |

## Decisiones y límites

- El `.cv` es un JSON versionado de proyecto completo, no un ZIP. Puede contener campos ocultos y foto: se pide confirmación. La importación siempre crea un CV nuevo salvo que se elija explícitamente abrir un proyecto existente por hash. Los PDF ATS no llevan adjunto; el hash solo funciona en la instalación que conserva el registro.
- El registro de exportaciones guarda datos completos en SQLite local. Si se elimina definitivamente un CV guardado, se eliminan sus registros y borradores. Los PDF externos y copias previas no se eliminan. La reconciliación verifica ambos archivos finales antes de marcar como completado; no borra ni sobrescribe archivos al reconciliar. La publicación de la pareja no es atómica como conjunto y requiere enlaces duros del filesystem, como en la entrega anterior.
- El respaldo SQLite es un snapshot consistente (incluye historial, borradores y registros); no es todavía el ZIP de backup previsto. La restauración automatizada no está disponible. Conservarlo en ubicación privada. El original de fotografía se mantiene solo en memoria durante edición, no en el `.cv`; se conserva el recorte final.
- El guardado del proyecto usa creación sin sobrescritura; los diálogos de selección aún no son una autorización vinculante en el backend. No se afirma que la política de seguridad esté cerrada. Los borradores son de modelos válidos; texto temporal de fecha malformada y cambios en los primeros 350 ms pueden perderse al cerrar abruptamente. El autoguardado no es una garantía contra todo fallo.
- La revisión de datos es por revisión optimista. Los borradores de una revisión que ya cambió se recuperan como copias independientes. La retención queda sin límite configurable por ahora.

## Validación efectuada

- 18/18 pruebas Node de dominio, incluyendo las 11 anteriores.
- TypeScript estricto para catalog, model, projection y workflows: correcto.
- Análisis sintáctico de todos los archivos TS/TSX: sin errores sintácticos. No equivale al typecheck integral.
- Python SQLite: migración 1→2 con documentos y revisiones existentes, índice de exportación, `VACUUM INTO` bajo WAL y `quick_check`: correcto. No ejecuta los comandos IPC Rust.
- En esta entrega quedaron pendientes la compilación, la ejecución de la aplicación y las pruebas de exportación PDF.

## Próximo bloque agrupado

1. Restauración de backups con validación y copia de seguridad previa, retención configurable y perfil base.
2. Recuperación textual controlada ATS, informe de campos dudosos y flujo de revisión; copia de elementos individuales y perfil.
3. Robustecer journal, rutas nativas y esquemas Rust; normalizar y persistir fuentes fotográficas privadas con exclusión rigurosa de los PDF.
4. Localización EN completa, accesibilidad y corrección de riesgos de cierre.
5. Viabilidad H0 y pruebas integrales Windows/React PDF en entorno con dependencias. El plan completo se conserva en PLAN_DESARROLLO.md; historial anterior en ENTREGA_01.md.
