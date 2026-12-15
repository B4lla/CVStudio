# Entrega 12 — refinamiento editorial sobrio

## Referencias y decisiones
- [Novorésumé Minimalist](https://novoresume.com/resume-templates/simple-minimalist): una familia tipográfica, acento limitado, espacios funcionales y ausencia de decoración.
- [Novorésumé Professional](https://novoresume.com/resume-templates/professional): separación de datos auxiliares y trayectoria.
- [Harvard MCS Bullet Point Resume](https://careerservices.fas.harvard.edu/resources/bullet-point-resume-template/): presentación lineal para ATS y viñetas.
- [Awesome-CV](https://github.com/posquit0/Awesome-CV): referencia editorial y disciplina de pruebas de regresión de PDF. No se ha copiado código ni se declara equivalencia con estas plantillas.

## Diseño implementado
Visual: A4, panel lateral gris papel #F0F3F4 con margen exterior (20 pt lateral, 25 pt superior), tipografía oscura #26343D y acento #234B58. El panel termina por debajo del contenido en CV de una página; en multipágina solo aparece en la primera. El ancho de la zona lateral sigue siendo 191 pt, zona de texto x=34–176 pt, zona principal x=215–559,28 pt. Sin foto y sin secciones laterales, uno o dos contactos pasan a la cabecera de ancho completo. La foto opcional mide 92 × 112,91 pt, esquinas discretas de 1,5 pt; no se añade un retrato por defecto. Se suprime la línea ornamental de cabecera y las líneas repetidas en el lateral. Separadores funcionales principales de 0,45 pt. Nombre de hasta 27 pt, cuerpo principal 10,5 pt, lateral 9,5 pt, título de sección 12,5/11,2 pt. Espacios de sección/entrada 13/10 pt en modo normal y 8/5 pt en compacto; las secciones que comienzan una página no reciben espacio superior redundante. Se conservan las fechas alineadas si caben y el flujo de continuación de ancho completo.

ATS: márgenes laterales de 48 pt (16,93 mm), superior 42 pt, inferior 45 pt, nombre 26 pt, sección 12 pt, cuerpo 10,5 pt, interlineado normal 1,42. Ajuste de espacios de cabecera, filas de contacto y sangría de viñetas. Separadores 0,45 pt como artefactos; se mantiene una columna, sin fotos, tablas, iconos, barras de competencia, etiquetas comerciales o adjuntos. La versión compacta solo se selecciona cuando evita la segunda página sin eliminar texto ni reducir cuerpo.

## Resultados
- 32/32 PDF de 16 CV ficticios (57 páginas), 160/160 métodos de extracción independientes. Se añaden casos de contacto único y foto sin más contenido. Ver RESULTADOS_PDF_12.json.
- 66/66 pruebas Node, 15/15 Python, 4 negativas del escritor; TypeScript estricto del núcleo PDF superado. Se añade control de márgenes, límites del panel, reglas, sangría y contraste. El ejemplo completo cabe en una página de ambos formatos. Se revisan visualmente páginas representativas completas, nombre largo y continuación; todas se renderizan automáticamente.
- Sin cambios en datos, escritura PDF, metadatos, adjuntos o política de privacidad. Las pruebas verifican estructura ATS, fuentes, Unicode, extracción, privacidad y metadatos.

## Límites
Diseño propio, paleta fija, no copia oficial Europass. XML experimental, clasificación por ATS comercial no verificada; tampoco se ha ejecutado la UI, PDF.js ni Tauri/Windows. Se usan fuentes Noto Sans locales equivalentes, no el bundle de producción exacto. Los ejemplos contienen datos ficticios y una imagen de prueba; no constituyen una plantilla oficial. Aviso no fatal de conexión SQLite en prueba Python.
