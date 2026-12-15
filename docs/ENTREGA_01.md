# Registro de desarrollo — Entrega 01

Fecha: 14/12/2026. Base: plan 1.1. Agrupación: F01–F04 más implementación inicial transversal F05–F11. Se distingue código escrito, comprobación independiente y aceptación completa. **Ninguna fase se declara cerrada en su totalidad.**

| Fase | Código desarrollado | Pendiente principal |
|---|---|---|
| F01 | Estructura Tauri/React, versiones propuestas, Vite, linter, configuración y ADR provisionales | Lockfiles, referencia oficial, prueba integral multipágina, WebView2, licencias y prueba offline |
| F02 | Modelo discriminado de 17 clases de sección, catálogo, Zod, fechas y URLs, proyecciones, CRUD/revisiones y migración SQLite | Zod ejecutado, validación exhaustiva Rust, migraciones futuras, normalización, consistencia de fechas, todos los campos específicos del plan |
| F03 | Biblioteca, búsqueda, creación, apertura, duplicación, favoritos, archivo, papelera y navegación | Tarjetas con miniaturas, páginas cacheadas, perfil reutilizable, configuración global |
| F04 | Formularios por catálogo, entradas dinámicas, orden con botones, ocultación, duplicación, eliminación y deshacer/rehacer en sesión | Drag-and-drop, copiar entre CV, reutilización de perfil, edición de visibilidad por variante y campo, validaciones de formulario completas, atajos adicionales |
| F05 | Plantilla visual propia, A4, jerarquía, fuente local por dependencia y foto opcional | Referencia Europass seleccionada/licencias, validar render y composición, cabecera de continuación y golden tests |
| F06 | Plantilla ATS lineal, sin foto, encabezados ES/EN, extracción y comparación preliminar | Verificar fuente/texto, inspección estructural sin imágenes, cobertura de casos largos, segundo extractor y pruebas ATS reales |
| F07 | PDF.js con canvas, páginas, zoom, texto y debounce; se descartan resultados obsoletos y se bloquea exportación antigua | Cancelación de render efectivo, caché avanzada, prueba de paginación, fuentes y rendimiento |
| F08 | Pareja desde snapshot, adjunto visual filtrado, ambos limpios, importación de adjunto, escritura no-clobber con rollback básico | Índice/hash y snapshot local, `.cv`, recuperación textual ATS, autorización nativa de rutas, diario persistente, colisiones y sobrescritura controlada |
| F09 | Recorte centrado a JPG mediante Canvas, límites básicos, sin EXIF de original en salida | Comprobación antes de decodificar, rotación, zoom, brillo, contraste y gestión de assets |
| F10 | Guardado manual, conflicto optimista, historial básico y papelera | Autoguardado, backups, retención, protección al cerrar y recuperación ante caída |
| F11 | Etiquetas del PDF ES/EN, controles etiquetados, foco visible y botones de orden | Interfaz EN completa, fechas localizadas, Unicode completo, pruebas de accesibilidad y teclado |
| F12 | CSP inicial, permisos de diálogo mínimos y límites preliminares | Auditoría, compilación, instalador, pruebas AC, medidas, endurecimiento, licencias y manual final |

## Validación efectuada

- `npm run test:core`: 11 pruebas correctas (Node 22, sin dependencias externas).
- `tsc --strict --noEmit --target es2022 --module esnext --moduleResolution bundler --allowImportingTsExtensions src/core/{catalog,model,projection}.ts`: correcto para estos tres módulos.
- Migración SQLite ejecutada en memoria mediante Python: versión 1 y eliminación en cascada de revisiones comprobadas.
- Las pruebas Zod están escritas, no ejecutadas. No se ha generado ni inspeccionado un PDF real con el motor propuesto. No se ha abierto WebView2 ni ejecutado el binario.
- Bloqueos: acceso DNS/registro npm no disponible (EAI_AGAIN); no se dispone de Rust/cargo. No se han fabricado lockfiles ni afirmado compilación exitosa.

## Siguiente pasada propuesta

1. Cerrar prueba de viabilidad H0 (instalación y lockfiles, errores de tipos y Rust, render dual real con fixture multipágina, recuperación del adjunto y extracción ATS).
2. Consolidar F02–F04: esquemas y límites en backend, validación de fechas, catálogos de campos pendientes, autoguardado seguro y edición cruzada.
3. Mejorar F05–F08: golden de diseño, layout de continuación y párrafos extensos, detección de pérdida de texto, exportación con diario y recuperación por hash.
4. Continuar F09–F12 según el plan, agrupando dependencias coherentes; no cerrar una fase por el mero hecho de haber escrito el código.

La aplicación está en estado de **implementación inicial no validada**, no de MVP listo para distribuir.
