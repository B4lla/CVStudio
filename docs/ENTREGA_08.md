# Registro de desarrollo — Entrega 08 (v0.8.0)

Base: entrega 07. El plan original permanece intacto. Nueva prioridad solicitada: interoperabilidad real Europass, estructura interna PDF y extracción ATS, además del diseño.

| Área | Código implementado | Pendiente de aceptación |
|---|---|---|
| F05 Europass | Candidate XML experimental en attachment.xml, junto con JSON propio; fechas parciales, experiencia/educación estructuradas, otros bloques preservados como secciones personalizadas; únicamente proyección Visual | Verificar importación oficial de los datos completos, nombre/apellidos, codificaciones y fotografía; elegir una plantilla oficial y cotejar PDF de referencia; no se declara equivalencia |
| F06 ATS | Texto real lineal, enlaces como texto, guiones, comprobación de orden del stream y geométrico, detección de caracteres U+FFFD y texto fuera de página, inspección de fuentes/ToUnicode | Ejecutar fixtures reales, comprobar fuentes y cobertura Unicode en el renderer, dos motores externos y ATS con autorización |
| F07–F08 | Finalización Info/XMP/Lang; adjuntos asociados AFRelationship Data; informe estructural en vista previa; PDF limpio opcional | Integración de pdf-lib/PDF.js/React-PDF y reimportación; confirmar lista de adjuntos, pruebas multipágina |
| F12 | Detección de acciones, formularios, cifrado, firmas, recursos gráficos y adjuntos en exportaciones; script independiente local | Tagged PDF semántico real (no se genera un árbol ficticio), validación PDF/UA/PDF/A si se decide implementar, auditoría de importaciones y distribución |

## Comprobaciones ejecutadas
- 50/50 pruebas de dominio Node (4 nuevas). TypeScript estricto del módulo XML; XML sintácticamente bien formado comprobado con lxml sin resolver entidades ni red. Esto no es validación contra el XSD oficial.
- 2/2 pruebas Python del preflight independiente sobre PDF sintéticos (fuentes no incrustadas y adjuntos). No son documentos generados por CV Studio.
- Sintaxis TS/TSX revisada con transpiler; no es compilación integral.
- Pendientes pruebas de integración browser `tests/pdf-fixtures.html`, Rust/Tauri, PDFs reales, importación Europass oficial e instalador. No hay dependencias npm instaladas ni compilador Rust en este entorno.

## Decisiones
- El PDF Visual se identifica como generado por CV Studio; no se copia un sello, firma digital, identificador de cuenta ni metadatos de productor oficial. El atributo de agencia en DocumentID identifica el esquema de interoperabilidad experimental, no el emisor.
- Visual reimportable contiene ahora dos adjuntos; desmarcar el control elimina ambos. ATS siempre limpio. Los datos no mapeados a campos Europass nativos se incluyen como texto adicional; no se inventan prefijos, códigos ni dimensiones CEFR. Nombre y apellidos requieren revisión porque el modelo anterior solo conserva nombre completo.
- SHA-256 sirve para identidad/integridad local; no es una firma digital. Los metadatos no son prueba de procedencia. No se afirma conformidad PDF/A, PDF/UA, Europass ni garantía de puntuación ATS. `StructTreeRoot` se inspecciona, no se simula.
- Plantilla visual anterior conservada mientras no exista referencia oficial reproducible; se evita cambiar el diseño a ciegas. Se incluye comparador visual local y preflight de dos motores independientes. Ver `INTEROPERABILIDAD_PDF.md`.
