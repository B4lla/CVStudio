# Entrega 10 — rediseño editorial y ATS (0.10.0)

## Diseño
- Visual: retícula A4, columna lateral de 191 pt (32 %), fondo azul claro, fotografía 96 × 117,8 pt cuando existe, datos de contacto y permisos visibles, habilidades técnicas/personales, idiomas e información adicional. La zona principal muestra nombre, puesto, perfil, experiencia, educación, certificaciones, proyectos y otras secciones, con jerarquía tipográfica y líneas divisorias. Se mantiene la misma fuente, medición de anchura real, proyección de privacidad y escritor PDF.
- Si no existen datos laterales, se usa todo el ancho desde la primera página. Si una sección no cabe de forma completa en la columna lateral, se traslada a la zona principal. Las páginas de continuación utilizan todo el ancho. Los saltos manuales de primera entrada arrastran su encabezado; los saltos manuales siguen ignorándose en ATS. La posición de las secciones laterales es automática, no personalizable de forma independiente.
- ATS: única columna, tipografía sobria, títulos de sección con separadores vectoriales discretos marcados como /Artifact, espaciado revisado. No se añaden fotografías, tablas, adjuntos, anotaciones, ni texto decorativo al flujo. Los separadores no están en el árbol semántico. Se conservan las comprobaciones exactas de orden, Unicode, fuentes y metadatos de la entrega 09.
- Visual: contenido principal primero dentro del flujo PDF y contenido lateral después; el orden geométrico global puede mezclar columnas. La comprobación de proyección conserva todos los bloques y su multiplicidad, la extracción interna se compara exactamente y la geométrica se comprueba por regiones. Poppler layout se comprueba mediante inventario completo de palabras. El adaptador PDF.js aplica validación regional, pero aún no se ha ejecutado en el navegador.

## Resultados ejecutados
- 20 PDF reales de 10 currículums de ejemplo ficticios: 43 páginas. Cinco comprobaciones de extracción por documento (100/100), con la distinción anterior entre orden lineal y regiones. pypdf estricto, PyMuPDF, Poppler; fuentes Noto Sans TrueType locales con fontkit, no los archivos exactos de Fontsource del bundle. Ver `RESULTADOS_PDF_10.json`.
- Casos: español con foto ficticia, inglés, mínimo, 30 experiencias, salto manual, Unicode latino extendido, párrafos, 35 competencias, enlace largo y ausencia de columna lateral. Comprobación de contenido, privacidad, metadatos, fuentes, mapas Unicode, adjuntos, tags ATS, límites y ausencia de solapes detectados por las cajas de texto, y renderización de las 43 páginas. Inspección manual de la primera página Visual, primera ATS y página de continuación de competencias. No se inspeccionó manualmente cada página.
- 58/58 pruebas Node de dominio, 15/15 Python de almacenamiento/inspección (aviso ResourceWarning de conexión SQLite en prueba, sin fallo), 4 casos negativos del escritor. TypeScript estricto del núcleo PDF superado. No se ha compilado ni ejecutado la app completa.

## Límites / aceptación pendiente
- Diseño propio de inspiración Europass, no una copia exacta oficial. El Candidate XML y la importación Europass oficial siguen siendo experimentales/no verificados. No se han añadido sellos ni firmas falsas. No se certifica PDF/A o PDF/UA ni clasificación por ATS comercial.
- Los permisos de trabajo permanecen en la política previa de privacidad (solo Visual). Otros permisos, como permiso de conducir, se pueden introducir en Información adicional. No se creó un nuevo campo dedicado.
- La geometría general de Visual puede concatenar palabras de columnas adyacentes en algunos extractores, por lo que para sistemas ATS debe utilizarse el documento ATS. Las limitaciones Unicode del motor anterior siguen vigentes. Los tokens excepcionalmente largos pueden ser rechazados de forma explícita.
- Dependencias npm/Rust y compilación Windows, prueba de UI, PDF.js y exportación nativa, y pruebas externas permanecen pendientes. No se distribuye ejecutable.

## Reproducción
Con las dependencias instaladas, `npm run test:core`; `npm run test:pdf:portable -- OUTPUT REGULAR.ttf BOLD.ttf PHOTO.jpg` con Noto Sans local y foto ficticia JPEG; `python tests/verify_portable.py OUTPUT --report OUTPUT/report.json`. Para la integración web, `npm run dev`, abrir `http://127.0.0.1:1420/tests/pdf-fixtures.html`; para el flujo de escritorio, `npm run tauri dev`. Véase ENTREGA_09 para pruebas externas y de distribución aún pendientes.

Historial de entregas anteriores: ENTREGA_01.md a ENTREGA_09.md.

## Entrega 11 — 0.11.0

Refinamiento profesional de las dos plantillas, sin cambios de esquema de proyecto. 28/28 PDF reales, 53 páginas, 140/140 métodos de extracción, 62/62 pruebas Node y 15/15 Python. Ver ENTREGA_11.md y RESULTADOS_PDF_11.json. Pendiente validación integral de interfaz, PDF.js y Tauri, importación Europass oficial y clasificación por ATS comerciales.

## Entrega 12 — 0.12.0

Refinamiento visual y ATS, sin ampliar el esquema funcional. 32/32 PDF, 57 páginas, 160/160 extracciones, 66/66 Node, 15/15 Python. Ver ENTREGA_12.md. Continúan pendientes la UI, Tauri, importación Europass oficial y ATS comerciales.
