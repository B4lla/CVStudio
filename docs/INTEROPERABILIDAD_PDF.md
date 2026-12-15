# Interoperabilidad Europass y ATS — investigación y pruebas

CV Studio ofrece **Europass** como exportación independiente del par Visual y ATS. La vista previa y la descarga usan la misma maquetación. Las medidas se tomaron del PDF de referencia Template 4, color LightBlue, tamaño Medium. La columna de lectura ocupa de 160 a 572 pt y la columna de fechas y títulos termina en 148 pt. La variante usa Open Sans incrustada de 16, 11 y 10 pt, separadores azules de 0,5 pt y una foto circular optativa de 96 pt con contorno azul de 2 pt. Los contactos empiezan con la dirección, seguida de correo y teléfono. Los tres iconos utilizan los trazados rellenos de la referencia y se anclan a la línea base de su texto. Las fechas se alinean al extremo derecho de la columna izquierda y usan corchetes y un guion, con la precisión introducida en el editor. Las páginas siguientes arrancan en la columna de lectura, sin repetir la cabecera ni numerar páginas.

El catálogo enlaza `attachment.xml` mediante el árbol de adjuntos y `/AF`. El archivo es `text/xml` y lleva su tamaño y fechas. Candidate 4.0 conserva identificadores de exportación, idioma, orden de secciones estructuradas y las preferencias de Template 4, LightBlue, Medium y numeración desactivada. Las direcciones, localizaciones de empresas y centros, lenguas maternas y grupos de competencias digitales se guardan en elementos propios. Se conserva la precisión de las fechas y se usa texto adicional para campos sin correspondencia, incluido el nivel global de un idioma. La foto incluida, cuando está visible, es el recorte exportado.

El título PDF/XMP identifica el formato y el productor identifica a CV Studio. `Logo=FirstPage` es una preferencia para la regeneración en el editor oficial. La primera página incluye la marca morada de Europass, obtenida de sus [recursos de marca descargables](https://europass.europa.eu/es/node/2455). Queda pendiente comprobar la importación en la web oficial con datos ficticios.

## Evidencia
- Editor oficial (formatos aceptados: PDF + Europass XML, Europass XML): https://europa.eu/europass/eportfolio/screen/cv-editor?lang=en
- FAQ oficial: https://europass.europa.eu/en/faq?page=1 y https://europass.europa.eu/en/faq?page=2
- Europass ofrece varias plantillas: https://europass.europa.eu/en/what-difference-between-europass-profile-and-cv
- Referencia comunitaria de Candidate XML (ingeniería inversa, no normativa oficial ni garantía de aceptación): https://github.com/J0ker98/europass-cv/blob/main/docs/format.md y https://github.com/J0ker98/europass-cv/blob/main/docs/codifications.md. Describe attachment.xml, HR-XML 3 y extensiones Europass/EURES; se ha elaborado un mapeo propio parcial.
- Experiencia de terceros sobre importación: https://blog.diogo.site/europass-compatible-cv/ (la aceptación inicial no basta para comprobar que todos los campos se recuperan).
- Greenhouse, proveedor ATS: https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse (problemas con imágenes, tablas, cabeceras/pies, datos de contacto en cuadros).
- PDF Association: https://pdfa.org/resource/tagged-pdf-q-a/ (árbol semántico y orden lógico); https://pdfa.org/glossary-of-accessibility-terminology-in-pdf (Unicode y accesibilidad).
- Credenciales digitales Europass: https://europass.europa.eu/es/european-digital-credentials-learning (sellos electrónicos institucionales de credenciales, no evidencia de que todo CV esté firmado).
- PDF-LIB 1.17.1: https://pdf-lib.js.org/docs/api/classes/pdfdocument y https://github.com/Hopding/pdf-lib/blob/v1.17.1/src/core/embedders/FileEmbedder.ts (adjuntos, MIME y AFRelationship).

## Validación reproducible con documentos ficticios
1. Crear un CV ficticio con nombre compuesto, contacto, caracteres acentuados, enlaces, dos experiencias, educación, idioma, foto, secciones personalizadas y contenido multipágina. Introducir idénticos datos en CV Studio y en el editor oficial; descargar una plantilla oficial elegida (p.ej. Template1). No utilizar CV de terceros ni subir datos reales a analizadores externos.
2. Abrir la aplicación y `http://127.0.0.1:1420/tests/pdf-fixtures.html` durante desarrollo; ejecutar los casos integrales. Exportar Visual/ATS, con y sin adjuntos.
3. En una instalación de Python independiente, `python -m pip install pypdf pymupdf Pillow` (ReportLab únicamente para tests de herramienta). Ejecutar:

```powershell
python tools/pdf_preflight.py CV_ATS.pdf --ats
python tools/pdf_preflight.py CV_Visual.pdf --reference Europass_referencia.pdf
python tools/compare_layout.py Europass_referencia.pdf CV_Visual.pdf --images comparacion
```

Comparar páginas, geometría, fuentes, Unicode, metadatos, adjuntos, render y extracción (pypdf y MuPDF). Revisar cada PNG, saltos, viudas/huérfanas, tipografía, iconos o marcas, fechas, foto y alineación. Las diferencias de píxeles sirven para localizar diferencias, no para certificar el CV. `--include-text` es opcional: el informe por defecto no vuelca el texto del CV. No se automatizan subidas al editor oficial. Importar manualmente Visual ficticio al editor oficial, verificar todos los campos y su orden, volver a exportar y comparar. Probar también el ATS con un entorno de reclutamiento autorizado o local, comprobando campos recuperados y no una supuesta puntuación universal.

## Criterios de cierre
- Referencia oficial identificada por plantilla, fecha y hash; comparación con los mismos datos, aprobación visual página por página. No se declara paridad hasta completar esta prueba.
- XML correctamente formado, importación real y comprobación de cada sección. Completar nombres separados explícitos, códigos de país, teléfono, idiomas por dimensión y secciones aún no nativas; no inferirlos.
- ATS: A4, texto seleccionable, Unicode y fuentes incrustadas, orden correcto en ambos extractores, sin imágenes, anotaciones, adjuntos ni formularios, ausencia de datos ocultos, sin caracteres de sustitución. Metadatos veraces y mínimos. El código actual muestra advertencias de fuentes/ToUnicode; el script `--ats` las considera errores.
- Una firma criptográfica solo puede hacerse con credenciales y flujo de firma reales, no insertando una imagen, inventando un certificado o copiando un diccionario PDF. No simular firma ni declaración de PDF/A o PDF/UA. Implementar etiquetado semántico real si se exige accesibilidad PDF/UA y validar con veraPDF y revisión humana.
