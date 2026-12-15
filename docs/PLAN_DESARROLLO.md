# CV Studio — Plan integral de desarrollo

**Versión del plan:** 1.1 · 14 de diciembre de 2026  
**Estado:** propuesta de especificación técnica y funcional, sin implementación  
**Plataforma inicial:** Windows 11 · aplicación de escritorio local  
**Objetivo:** un único editor de currículums, dos PDFs profesionales por exportación y posibilidad de recuperar los CV propios para editarlos.

## Índice

1. [Alcance y decisiones](#1-alcance-y-decisiones)
2. [Experiencia de usuario](#2-experiencia-de-usuario)
3. [Secciones y campos](#3-secciones-y-campos)
4. [Edición y reutilización](#4-edición-y-reutilización)
5. [Plantillas Europass y ATS](#5-plantillas-europass-y-ats)
6. [Paginación y generación](#6-paginación-y-generación)
7. [Exportación simultánea](#7-exportación-simultánea)
8. [Importación y archivos editables](#8-importación-y-archivos-editables)
9. [Fotografía](#9-fotografía)
10. [Gestor y persistencia](#10-gestor-y-persistencia)
11. [Validación y análisis ATS](#11-validación-y-análisis-ats)
12. [Internacionalización y accesibilidad](#12-internacionalización-y-accesibilidad)
13. [Arquitectura tecnológica](#13-arquitectura-tecnológica)
14. [Modelo de datos y contratos](#14-modelo-de-datos-y-contratos)
15. [Estructura del repositorio](#15-estructura-del-repositorio)
16. [Seguridad y privacidad](#16-seguridad-y-privacidad)
17. [Rendimiento y distribución](#17-rendimiento-y-distribución)
18. [Pruebas y criterios de aceptación](#18-pruebas-y-criterios-de-aceptación)
19. [Plan de desarrollo y entregas](#19-plan-de-desarrollo-y-entregas)
20. [Estimación y definición de terminado](#20-estimación-y-definición-de-terminado)
21. [Ampliaciones futuras](#21-ampliaciones-futuras)
22. [Riesgos y decisiones pendientes](#22-riesgos-y-decisiones-pendientes)
23. [Referencias](#23-referencias)

---

## 1. Alcance y decisiones

### 1.1 Requisitos principales

- Crear, modificar, duplicar, guardar, recuperar y eliminar currículums.
- Introducir datos mediante formularios dinámicos; sin diseñar manualmente el documento.
- Mantener una plantilla visual fija, profesional y reconocible, basada en Europass.
- Generar **exactamente dos documentos PDF por exportación ordinaria**, desde el mismo CV y en una sola acción:
  - **CV visual (estilo Europass):** presentación cuidada para lectura humana, con fotografía opcional.
  - **CV ATS:** presentación simplificada, textual y lineal, para plataformas de selección automatizada.
- Recalcular independientemente la cantidad de páginas de ambos PDF según su contenido.
- Importar los archivos propios para editar, sin depender de un servidor ni de una cuenta.
- Permitir añadir, eliminar, reordenar y ocultar cualquier número razonable de experiencias, estudios y secciones.
- Mantener el proyecto local y usable sin conexión; no exigir suscripción ni IA.

### 1.2 Decisiones de diseño

| Tema | Decisión propuesta |
|---|---|
| Nombre provisional | CV Studio |
| Entorno | Escritorio Windows, multiplataforma a futuro |
| Datos | Una fuente de verdad estructurada; dos representaciones |
| Plantilla visual | Europass como referencia; una variante fija y versionada |
| Plantilla ATS | Una columna, texto real, sin imágenes ni tablas |
| Exportación | Dos PDF; archivo editable de proyecto opcional, no obligatorio |
| Importación | Fidelidad máxima desde PDF visual propio; ATS limpio recuperable con limitaciones descritas en §8 |
| Almacenamiento | SQLite local y copias portables |
| Idiomas | Español e inglés desde la v1.0 |
| Licencia del código | MIT o Apache-2.0, pendiente de decisión |
| Privacidad | Sin telemetría, cuentas, servicios externos ni envío de datos por defecto |

**Europass:** la Comisión Europea lo presenta como uno de los formatos de CV más reconocidos en Europa. Tiene varias plantillas visuales, no un único diseño universal. La aplicación seleccionará una referencia concreta y congelará su estilo. Hasta verificar la licencia de los recursos y la conformidad con los formatos oficiales, se identificará como «estilo Europass», sin logotipos institucionales ni afirmar certificación, afiliación o interoperabilidad oficial. Si se requiere un CV Europass oficial, se deberá utilizar el editor oficial o validar una integración autorizada antes de prometer esa característica. [R1–R3]

**ATS:** no existe un único filtro ni una garantía universal de superar los procesos de selección. El objetivo es facilitar la lectura automática sin alterar la veracidad del contenido. Las instrucciones de cada oferta prevalecen (por ejemplo, si exige DOCX en lugar de PDF). [R4–R5]

### 1.3 Fuera del MVP

Sin editor libre tipo Word, Canva o Figma; sin marketplace de plantillas; sin colaboración en tiempo real; sin cuentas, nube obligatoria, OCR generalista, IA o automatización de candidaturas. No convertir la aplicación en una suite ofimática.

## 2. Experiencia de usuario

### 2.1 Pantallas

| Pantalla | Función |
|---|---|
| Mis currículums | Crear, buscar, importar, duplicar, renombrar, abrir, borrar, recuperar |
| Editor | Formularios por sección, gestión de foto y orden, validaciones y guardado automático |
| Vista previa | Pestañas Visual / ATS, páginas reales, zoom, navegación y estado de generación |
| Exportación | Elegir carpeta, nombres, confirmar privacidad, previsualizar y generar ambos PDF |
| Importación | Identificar archivo, verificar versión, revisar contenido y decidir nuevo CV o reemplazo |
| Configuración | Idiomas, carpetas, backups, tema de la aplicación y preferencias |
| Historial | Restaurar versiones y recuperar cambios ante errores |

### 2.2 Distribución del editor

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ CV Studio | Mis CV | CV: Data Engineer       Guardado ✓ | Exportar ambos │
├───────────────────────────────┬──────────────────────────────────────────┤
│ Datos personales             │ Vista previa: [Visual Europass] [ATS]    │
│ Fotografía                    │                                          │
│ Perfil profesional           │           ┌─────────────────┐            │
│ Experiencia        + Añadir   │           │                 │            │
│   ≡ Experiencia 1      Editar │           │    Página 1     │            │
│   ≡ Experiencia 2      Editar │           │                 │            │
│ Educación          + Añadir   │           └─────────────────┘            │
│ Certificaciones    + Añadir   │          Página 1/2   Zoom 100%          │
│ Habilidades                   │          Visual: 2 págs. | ATS: 1 pág.   │
│ Idiomas / Proyectos / Otros   │                                          │
└───────────────────────────────┴──────────────────────────────────────────┘
```

La vista previa se construye con el mismo PDF que se exportará, no con una aproximación HTML. La interfaz permitirá cambiar el ancho de paneles y, en ventanas pequeñas, alternar edición y vista previa. El tema claro/oscuro solo afectará a la aplicación. La plantilla impresa permanecerá invariable.

### 2.3 Flujos

- **Nuevo CV:** elegir nombre interno e idioma; rellenar identificación; añadir secciones y foto; revisar ambas vistas; exportar.
- **Editar:** abrir desde la biblioteca o importar un PDF propio; actualizar campos; recalcular vistas; exportar otra pareja de archivos.
- **Adaptar a una oferta:** duplicar CV; seleccionar experiencias y habilidades reales pertinentes; modificar el perfil; exportar ambas versiones sin afectar al original.
- **Importar:** seleccionar o arrastrar PDF / proyecto; identificar formato; validar; mostrar resumen y advertencias; crear nuevo por defecto o reemplazar con confirmación y copia de recuperación.
- **Errores:** mensajes concretos y acciones de recuperación; no perder modificaciones por fallo del generador PDF.

## 3. Secciones y campos

Todos los apartados salvo el nombre mínimo serán opcionales. No insertar secciones vacías ni marcadores sin rellenar en los PDF.

| Sección | Campos y comportamiento |
|---|---|
| Datos personales | Nombre, apellidos, título profesional, correo, teléfono, ciudad, país; dirección, nacionalidad o permiso de trabajo solo si se desea y procede |
| Contacto y redes | LinkedIn, GitHub, portfolio, web, enlaces personalizados; etiquetas y URLs visibles |
| Fotografía | Imagen opcional, recorte, zoom, rotación, posición; solo versión visual |
| Perfil profesional | Resumen, objetivo o especialización; párrafos y viñetas |
| Experiencia laboral | Empresa, cargo, ubicación, modalidad, fechas, responsabilidades, logros, tecnologías y enlace |
| Prácticas | Empresa, puesto, fechas/duración, funciones y logros; agrupables con experiencia |
| Educación y formación | Centro, titulación, especialidad, ubicación, fechas, descripción, nota opcional, nivel EQF opcional |
| Certificaciones | Nombre, entidad, fecha, caducidad, identificador y enlace de verificación |
| Cursos | Nombre, centro, duración, fecha, competencias y enlace |
| Habilidades técnicas | Grupos, tecnologías, herramientas, conocimientos; niveles textuales opcionales |
| Habilidades personales | Competencias interpersonales, organizativas y de comunicación |
| Idiomas | Idioma, nivel MCER A1–C2, lengua materna, acreditación y, opcionalmente, niveles por destreza |
| Proyectos | Nombre, rol, descripción, fechas, tecnologías, resultados y enlace |
| Premios y reconocimientos | Título, entidad, fecha y descripción |
| Voluntariado | Organización, rol, fechas, funciones y resultados |
| Publicaciones | Título, medio, fecha, DOI/URL y descripción opcional |
| Conferencias y eventos | Nombre, papel, entidad, fecha y descripción |
| Asociaciones y afiliaciones | Organización, rol y fechas (solo si el usuario decide incluirlas) |
| Referencias | Nombre, organización, cargo, contacto y permiso para compartirlo; ocultas por defecto |
| Información adicional | Carnet, disponibilidad, movilidad u otros datos pertinentes |
| Secciones personalizadas | Título, elementos, fechas opcionales, texto, listas y enlaces; categoría ATS estándar asignable |

### 3.1 Reglas de los datos

- Cada elemento y sección tiene identificador estable, orden y visibilidad; listas dinámicas sin un número fijo de entradas.
- Fechas parciales (año o mes/año), fechas completas si procede y opción «actualidad»; no inventar días para fechas incompletas.
- Experiencia y formación en orden cronológico inverso por defecto, con opción de orden manual.
- Normalizar espacios y saltos de línea, respetar tildes y caracteres internacionales; no corregir automáticamente nombres propios.
- Campos largos permiten texto y viñetas simples; no HTML arbitrario, macros, tablas incrustadas ni estilos individuales que rompan la plantilla.
- Permitir que una sección personalizada use una categoría ATS reconocible, sin inventar equivalencias.
- Evitar exigir DNI, fecha de nacimiento, estado civil, dirección exacta u otros datos innecesarios. No exportar datos de terceros sin revisión.

## 4. Edición y reutilización

### 4.1 Operaciones obligatorias

- Añadir, editar, borrar, duplicar y ocultar elementos y secciones; activar nuevamente contenido oculto.
- Reordenar mediante drag-and-drop y botones de subir/bajar accesibles por teclado.
- Colapsar/expandir formularios; detectar campos pendientes y saltar a ellos.
- Cambiar títulos en la vista visual dentro de límites razonables; el ATS conservará encabezados estándar.
- Guardado automático con debounce y guardado manual; indicador guardando/guardado/error.
- Deshacer/rehacer edición, eliminación, reordenación, cambios de visibilidad y foto; persistir historial de versiones por separado.
- Copiar elementos entre CV; duplicar el documento completo; utilizar datos personales como base reutilizable.
- Atajos: Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Z, Ctrl+Y, Ctrl+Shift+E (exportar), Ctrl+F (buscar), sujetos a las convenciones del SO.
- Confirmar operaciones destructivas, permitir restauración desde papelera.

### 4.2 Consistencia entre variantes

Por defecto, ambos documentos contienen los mismos datos profesionales visibles: experiencia, formación, proyectos, competencias y fechas. Las diferencias son de presentación (y de privacidad, como ausencia de foto en ATS). Las exclusiones específicas de cada salida se limitan a campos explícitos y quedan reflejadas en el resumen de exportación. No generar dos redacciones divergentes automáticamente ni duplicar el modelo de datos.

## 5. Plantillas Europass y ATS

### 5.1 CV visual — estilo Europass

La fase inicial fijará una plantilla de referencia del editor oficial Europass, con captura de referencia obtenida lícitamente y documento de diseño. Se conservará esa elección en `europass-style-v1`.

Características propuestas:

- A4 vertical (210 × 297 mm), márgenes aproximadamente 15–18 mm; valores definitivos en tokens de plantilla.
- Cabecera con nombre destacado (22–26 pt), puesto, datos de contacto con etiquetas y fotografía opcional de proporción fija.
- Jerarquía de apartados reconocible de Europass: perfil, experiencia, educación/formación, competencias, idiomas y demás apartados pertinentes.
- Fechas y títulos claramente diferenciados, contenido principal amplio, acento cromático sobrio azul/gris, fondo blanco y separación uniforme.
- Texto de cuerpo de 10–11 pt; títulos de sección de 12–14 pt; tipografía de licencia redistribuible, incrustada en el PDF.
- Fotografía en la primera página únicamente; cabecera de continuación discreta en páginas siguientes y numeración cuando haya varias páginas.
- Si no hay foto, aprovechar el espacio sin dejar un marcador vacío.
- Enlaces seleccionables y clicables, sin depender exclusivamente de iconos.
- Sin marcas de agua, publicidad ni símbolos institucionales no autorizados.
- Mantener identidad visual entre CV y páginas sin ofrecer colores, posiciones, márgenes o fuentes arbitrarias al usuario. Espaciado compacto opcional dentro de límites definidos de la misma plantilla.

La plantilla no se presentará como CV oficial emitido por la Unión Europea ni se afirmará que un PDF propio pueda importarse en el portal Europass hasta demostrarlo. [R1–R3]

### 5.2 CV ATS — formato lineal estandarizado

Diseño específico `ats-v1`: cronológico inverso, texto negro sobre blanco, una sola columna, sin elementos gráficos.

- A4 vertical, márgenes de 15–20 mm, cuerpo 10.5–11 pt y fuente común como Noto Sans, Liberation Sans o equivalente compatible.
- Nombre, cargo, email, teléfono, ciudad y enlaces como texto al inicio del cuerpo del documento (no en cabeceras/pies técnicos).
- Encabezados conocidos: Perfil profesional, Experiencia laboral, Educación, Habilidades, Certificaciones, Idiomas, Proyectos; equivalentes convencionales en inglés.
- Cargo, empresa, ubicación y fechas en secuencia lineal, seguidos de viñetas normales o guiones.
- Fechas homogéneas y palabras completas; mostrar el dominio o URL de enlaces cuando aporte información.
- Habilidades e idiomas escritos con texto; sin estrellas, gráficos de progreso, iconos, códigos QR ni niveles exclusivamente visuales.
- Sin fotografía, columnas, tablas de maquetación, cajas de texto, marcas de agua, fondos, logos, cabeceras/pies repetitivos ni numeración decorativa que interfiera con el orden de lectura.
- Texto Unicode seleccionable y extraíble; fuentes con correspondencia correcta de caracteres, sin convertir la página en imagen ni trazados vectoriales de letras.
- Sin contraseña, bloqueo de copia, scripts ni adjuntos de edición en la variante ATS ordinaria.
- Conservar términos técnicos reales, abreviaturas acompañadas de su forma desarrollada cuando sea útil y esté disponible, y logros cuantificables aportados por el usuario.
- No reducir el tamaño a valores ilegibles ni imponer una página. No añadir palabras clave invisibles, texto blanco, habilidades falsas o repeticiones artificiales.

Estos criterios reducen problemas conocidos de parsing; no certifican el resultado frente a todos los ATS. [R4–R5]

### 5.3 Comparativa

| Característica | Visual | ATS |
|---|---|---|
| Objetivo | Lectura humana y presentación | Extracción de datos y lectura automática |
| Referencia | Europass, variante fija | CV cronológico de una columna |
| Fotografía | Opcional | Nunca |
| Color | Acento discreto | Negro/blanco |
| Distribución | Composición visual estructurada | Lineal |
| Iconos | Opcionales, con texto equivalente | No |
| Encabezados | Convencionales, personalización limitada | Convencionales y localizados |
| Paginación | Independiente y automática | Independiente y automática |
| Texto real | Sí | Sí, requisito estricto |
| Datos editables incrustados | Por defecto, solo datos exportados y con aviso | No |
| Datos ocultos del proyecto | No por defecto | No |

### 5.4 Ejemplo de contenido (esquemático)

```text
VISUAL                              ATS
──────────────────────────────      ──────────────────────────────
[Foto] NOMBRE APELLIDOS              NOMBRE APELLIDOS
       Puesto profesional           Puesto profesional
       Correo · Teléfono            correo@example.com | +34 ...
                                    Ciudad, País | linkedin.com/...
PERFIL PROFESIONAL
Texto del perfil.                   PERFIL PROFESIONAL
                                    Texto del perfil.
EXPERIENCIA LABORAL
2023–Actualidad                     EXPERIENCIA LABORAL
Cargo · Empresa                     Cargo — Empresa, Ciudad
  • Funciones y logros              01/2023 – Actualidad
                                    - Funciones y logros
EDUCACIÓN Y FORMACIÓN
...                                 EDUCACIÓN
                                    ...
```

## 6. Paginación y generación

### 6.1 Reglas de maquetación

- Cada plantilla calcula su propia distribución; no forzar que ambas tengan idéntico número de páginas.
- Generar desde un snapshot inmutable del CV, con fuentes y assets locales versionados.
- Los títulos de sección deben ir acompañados del primer elemento o de un mínimo de líneas; evitar huérfanas y viudas.
- Mantener unidos el encabezado del puesto, empresa y fechas; si la experiencia completa cabe en una página normal, preferir mantenerla junta cuando el espacio desaprovechado sea razonable.
- Si un elemento supera la altura útil, dividir el cuerpo en párrafos, viñetas o líneas permitidas, sin aplicar `wrap={false}` a bloques mayores que una página.
- No cortar fotos, caracteres, enlaces ni líneas por los márgenes; permitir el ajuste de URLs y cadenas largas.
- No crear páginas vacías, duplicar contenido, superponer pies o reducir automáticamente la fuente de forma extrema.
- Permitir saltos manuales en la versión visual (opcional), con detección de saltos redundantes; ATS mantiene flujo automático.
- Eliminar páginas sobrantes al retirar información.
- Mostrar advertencias si el CV resulta demasiado largo; nunca truncar información silenciosamente.
- Numerar páginas visuales cuando corresponda; reservar de antemano el espacio de cabecera/pie.

### 6.2 Motor

1. Validar y normalizar snapshot.
2. Resolver secciones visibles y las proyecciones visual/ATS.
3. Construir un árbol semántico de bloques (títulos, fechas, párrafos, listas, enlaces, imágenes).
4. Renderizar con `@react-pdf/renderer` y políticas de wrapping diferenciadas por bloque.
5. Aplicar fuentes, reglas de continuidad y márgenes de la plantilla.
6. Generar bytes PDF y calcular conteo, tamaños y advertencias.
7. Extraer el texto y comprobar invariantes, especialmente en ATS.
8. Generar adjunto editable únicamente para visual cuando corresponda.
9. Presentar los bytes finales de cada variante en PDF.js y exportar exactamente esos bytes si no cambió la revisión.

Realizar una prueba técnica temprana de casos difíciles: encabezados aislados, listas extensas, más de una página por experiencia y caracteres multilingües. React-pdf documenta wrapping y limitaciones de bloques indivisibles; no asumir que la librería resuelve todos los casos sin reglas adicionales. [R6]

### 6.3 Vista previa y rendimiento

- Debounce de generación (~300–600 ms, ajustable por medición); cancelar o descartar resultados de revisiones obsoletas.
- Mostrar último PDF válido mientras se renderiza una nueva revisión; marcarlo como desactualizado y bloquear exportación de bytes antiguos.
- Renderizado diferido de páginas, caché por revisión/plantilla y liberación de blobs/URLs al sustituirlos.
- Si es viable en el entorno elegido, ejecutar generación y parsing fuera del hilo de UI mediante workers; comprobar compatibilidad en prototipo.
- Zoom, ajustar a ancho/página, siguiente/anterior, contador por variante, impresión directa y vista de texto ATS.

## 7. Exportación simultánea

### 7.1 Comportamiento obligatorio

El botón principal **Exportar ambos PDF** abre un diálogo para elegir carpeta y nombre base. Genera en una única operación lógica:

```text
Nombre_Apellidos_CV_Visual.pdf
Nombre_Apellidos_CV_ATS.pdf
```

Puede usarse un sufijo de puesto, idioma o fecha si el usuario lo elige. La exportación ordinaria produce dos archivos, no un ZIP ni un tercer archivo obligatorio. Otras acciones separadas podrán exportar proyecto, texto o copias específicas.

### 7.2 Modos y privacidad

- **Predeterminado:** visual reimportable con datos visibles de esa versión en un adjunto JSON; ATS limpio. Mostrar aviso de que el PDF visual contiene datos estructurados adjuntos, incluso si coinciden con lo visible.
- **Ambos limpios (opcional):** visual y ATS sin adjuntos ni datos internos; se conserva un índice local de exportaciones para recuperar el CV en la misma instalación. Ofrecer guardar proyecto `.cv` para portabilidad, sin hacerlo obligatorio.
- **Proyecto completo (acción separada):** incluye contenido oculto, configuración editable y fotografía normalizada; requiere elección explícita.
- No incluir datos ocultos, historial, identificadores internos del usuario, rutas del sistema, originales fotográficos ni referencias excluidas en los PDF enviados a empresas.
- Ofrecer PDF limpio individual y PDF editable de archivo privado como acciones avanzadas, sin alterar el comportamiento del botón principal.

### 7.3 Integridad y fallos

- Congelar una revisión del CV para ambas variantes; si se edita durante el proceso, la pareja sigue siendo coherente y se informa de la revisión exportada.
- Sanitizar nombres, tratar caracteres reservados y nombres de dispositivo Windows, detectar archivos existentes y solicitar sobrescritura, renombrado o cancelación.
- Validar ambas salidas antes de escribir en destino. Escribir primero en archivos temporales de la misma carpeta, realizar comprobaciones y publicar con renombrados y rollback de mejor esfuerzo. Dos archivos no se pueden reemplazar universalmente como una única operación atómica de sistema de archivos: registrar operación pendiente, informar cualquier fallo parcial y permitir recuperación.
- No marcar éxito hasta confirmar la existencia y validez de ambos archivos; no sobrescribir una copia anterior sin permiso.
- Registrar hash SHA-256 de los bytes finales y revisión exportada en la base local.
- Mostrar botones «Abrir carpeta», «Abrir visual», «Abrir ATS». Advertir si se supera un límite de tamaño configurable (objetivo habitual 1 MB por ATS y 2 MB por visual, sin garantía para fotos/contenido grandes).

## 8. Importación y archivos editables

### 8.1 Principio de funcionamiento

El PDF es un formato de presentación, no un formulario editable estructurado universal. La recuperación fiable se realiza a partir del modelo de datos original, no interpretando posiciones de texto y fotografías cuando existe una fuente estructurada.

El PDF visual propio puede llevar un adjunto `cvstudio-data.json` mediante `pdf-lib`. PDF.js permite recuperar adjuntos y extraer texto; se verificará la API concreta de la versión fijada de la dependencia. [R7–R8]

### 8.2 Contrato de archivo editable

```json
{
  "format": "cvstudio",
  "schemaVersion": 1,
  "appVersion": "1.0.0",
  "scope": "exported-visible-data",
  "templates": {"visual": "europass-style-v1", "ats": "ats-v1"},
  "locale": "es-ES",
  "document": {
    "personal": {"fullName": "Nombre Apellidos"},
    "sections": [],
    "photo": null,
    "settings": {}
  }
}
```

El ejemplo ilustra el sobre y no sustituye al esquema Zod completo. Definir formato, versión, migraciones y límites; almacenar foto normalizada/codificada, no su ruta local. No incluir contenido oculto en el adjunto por defecto. Un hash de integridad puede detectar corrupción accidental, pero no autentica por sí mismo el origen ni impide manipulación.

### 8.3 Orden de recuperación

1. Leer tamaño y firma del archivo; rechazar formatos no permitidos o claramente malformados.
2. Calcular SHA-256 y consultar índice local. Si hay coincidencia, ofrecer recuperar el snapshot original de exportación o abrir el proyecto actual (si existe). No confundir ambas revisiones.
3. Si no existe coincidencia local, buscar únicamente el adjunto esperado en PDF visual propio; validar esquema y versión, migrar si procede y reconstruir el modelo visible.
4. Para ATS limpio propio sin snapshot local, ofrecer recuperación asistida del texto generado en formato conocido, con encabezados y fechas estándar; reconocer solo patrones controlados, mostrar campos dudosos y confirmar manualmente. El resultado será parcial y no podrá recuperar fotografía, contenido oculto ni configuraciones que nunca estuvieron en ese PDF.
5. Para PDF externos o PDF propios modificados sin datos válidos, mostrar vista previa e informar que no hay importación exacta. La extracción asistida general de PDF externos queda para una fase futura; permitir empezar un proyecto vacío sin bloquear el flujo.
6. No reemplazar un proyecto sin revisión, confirmación y snapshot de recuperación.

### 8.4 Matriz de compatibilidad

| Archivo | Importación en otra instalación | Recuperación |
|---|---|---|
| Visual propio con adjunto válido | Sí | Datos visibles, foto exportada, orden y ajustes exportados |
| ATS propio limpio | Asistida, si se reconoce estructura | Solo información textual, revisión manual |
| Visual limpio / ATS con hash local conocido | No por hash fuera de esa instalación | Completa si sigue disponible snapshot local |
| Proyecto `.cv` | Sí | Completa, incluidos ocultos y foto normalizada |
| JSON estructurado válido | Sí | Según alcance de los datos incluidos |
| PDF Europass oficial | No en MVP, salvo compatibilidad validada posteriormente | No prometida |
| PDF de Word, Canva u otras herramientas | No exacta | Futura extracción asistida |
| PDF escaneado, cifrado, dañado | Rechazo o aviso controlado | OCR/desbloqueo no incluido |

**Decisión deliberada:** preservar un ATS sin adjuntos ni contenido innecesario. Un único PDF ATS limpio no puede recuperar datos que no contiene, especialmente la fotografía. Para trasladar y reeditar el CV exacto en otro equipo, utilizar el visual editable o el `.cv`. En la misma instalación, ambos archivos pueden recuperar el snapshot mediante su hash si se conserva el historial.

### 8.5 Evolución y validación

- Versiones de esquema independientes de versiones de plantilla.
- Migraciones secuenciales y probadas; preservar ID de elementos cuando proceda.
- Si el archivo proviene de una versión futura incompatible, no sobrescribirlo ni degradarlo silenciosamente; informar que requiere una versión compatible.
- No ejecutar JavaScript, formularios activos, acciones de lanzamiento, enlaces externos automáticos ni otros adjuntos.
- Si un servicio modifica el PDF o elimina el adjunto, puede perderse la reimportación exacta; advertir al usuario al exportar.

## 9. Fotografía

- Importar JPG/JPEG, PNG y WebP; arrastrar, seleccionar o pegar desde portapapeles.
- Vista previa del recorte con proporción de plantilla fija (p. ej., 3:4, a confirmar en el diseño de referencia).
- Recorte no destructivo sobre imagen local normalizada, zoom, desplazamiento, rotación, brillo y contraste básicos; restaurar ajustes y eliminar foto.
- Corregir orientación EXIF antes de eliminar metadatos; convertir a formato soportado por el motor PDF (JPEG/PNG), conservar transparencia si procede.
- Limitar peso, dimensiones y píxeles decodificados; reescalar a resolución suficiente para impresión; objetivo de foto exportada de pocos cientos de KB.
- No enviar imágenes a servidores; eliminación de fondo y ajustes inteligentes son opcionales para el futuro.
- Guardar solo la versión normalizada necesaria; exportar visual únicamente con el recorte final visible, sin revelar zonas recortadas. El `.cv` privado puede incluir la versión normalizada anterior al recorte para permitir reedición.
- ATS nunca incluye imágenes ni foto como adjunto o metadato.

## 10. Gestor y persistencia

### 10.1 Biblioteca local

- Crear desde cero, duplicar, renombrar, buscar por nombre/cargo/etiquetas, ordenar por última edición, marcar favoritos y archivar.
- Miniatura opcional cacheada, número de páginas por variante, fecha y estado del último guardado.
- Perfil base reutilizable con actualización explícita; no modificar automáticamente todos los CV al editar el perfil.
- Copiar experiencias, formación, proyectos y habilidades entre documentos.
- Papelera restaurable, borrado definitivo con confirmación, política de retención configurable.
- Seleccionar CV principal, versiones por puesto y por idioma. Al duplicar, asignar nuevo ID de documento y mantener relaciones solo si son deliberadas.

### 10.2 SQLite y ficheros

Propuesta: SQLite con tablas `documents`, `revisions`, `assets`, `export_records`, `settings`, `profiles` (opcional) y `schema_migrations`. Guardar el modelo CV como JSON validado por versión; indexar metadatos útiles. Evitar una tabla por cada tipo de sección si no aporta ventajas en una app local sencilla.

- Transacciones para guardar documento y revisión; integridad referencial y migraciones.
- Assets en BLOB o carpeta privada gestionada con hashes; elegir tras medir. Evitar archivos huérfanos y mantener referencias para historial.
- Guardado automático, revisiones con retención y snapshots fijados cuando se exporta; informar si se elimina una revisión que permite importar un PDF por hash.
- Control de conflictos al abrir el mismo CV en varias ventanas mediante revisión optimista; no aplicar «última escritura gana» sin advertencia.
- Directorios del sistema adecuados (`appData` de Tauri), nunca rutas fijas de un equipo concreto.
- Backup manual y programado local mediante API de backup SQLite o snapshot consistente, no copia directa de una DB abierta con WAL sin coordinar.
- Restauración de backup previa validación, copia de seguridad de datos actuales y confirmación; ZIP de backup distinto del exportador ordinario.

## 11. Validación y análisis ATS

### 11.1 Validación funcional

| Severidad | Ejemplos | Acción |
|---|---|---|
| Error | Nombre vacío, archivo corrupto, render imposible, fecha inválida que impide interpretación | Bloquear operación afectada y explicar corrección |
| Advertencia | Sin contacto, fecha incoherente, enlace incorrecto, sección demasiado larga, referencia sensible | Permitir tras revisión cuando no comprometa integridad |
| Sugerencia | Perfil muy breve, posibles duplicados, demasiadas páginas, término técnico sin aclarar | Opcional, nunca inventar contenido |

Comprobar formato razonable de email/teléfono/URL sin prohibir variantes internacionales; validar fechas parciales y relaciones entre inicio/fin; distinguir valores vacíos de cero; detectar texto que no puede renderizarse con la fuente seleccionada.

### 11.2 Comprobaciones ATS locales

- Verificar que todas las páginas contienen texto extraíble cuando se espera contenido.
- Comparar texto esperado, en orden semántico, con `getTextContent()` de PDF.js; normalizar espacios, guiones de separación y saltos de línea sin ocultar pérdidas reales.
- Confirmar que nombre, contactos, empleadores, puestos, fechas, educación y habilidades visibles se conservan; detectar duplicaciones u orden incorrecto.
- Usar un segundo extractor (p. ej., Poppler `pdftotext`) en pruebas de desarrollo para evitar depender de un único parser.
- Comprobar que la variante ATS no contiene imágenes, adjuntos, restricciones de extracción, columnas, elementos decorativos ni texto invisible destinado a manipular rankings.
- Mostrar vista de texto extraído con resaltado de problemas, número de páginas, peso y estado de cada comprobación.
- Ofrecer checklist de revisión de la oferta: palabras clave pertinentes y reales, formato pedido por la empresa, contacto y fechas.
- Si se incorpora análisis de una oferta pegada por el usuario, comparar términos localmente; no prometer una puntuación de ATS real ni garantizar entrevistas. No inventar competencias ni experiencia.

## 12. Internacionalización y accesibilidad

- Idioma de interfaz independiente del idioma del CV: `es-ES` y `en-GB`/`en-US` inicialmente; arquitectura i18n ampliable.
- Traducir encabezados, etiquetas y meses; mantener los textos escritos por el usuario sin traducción automática.
- Formatos de fecha consistentes dentro del documento; usar fechas textuales cuando ayuden y evitar ambigüedad.
- Niveles de idiomas MCER/CEFR A1–C2; opcionalmente desglosar comprensión, interacción y expresión con las denominaciones pertinentes. [R9]
- Tipografías locales con soporte para tildes, ñ, caracteres europeos y fallback; idiomas RTL y escrituras complejas requieren validación específica antes de declararse compatibles.
- Formularios con etiquetas, navegación por teclado, foco visible, contraste adecuado, mensajes de error accesibles, zoom de interfaz y texto alternativo cuando corresponda.
- PDF con texto seleccionable, estructura y orden de lectura comprobados; etiquetado PDF accesible y PDF/UA son objetivos adicionales si el motor lo permite, no certificaciones implícitas.

## 13. Arquitectura tecnológica

### 13.1 Stack propuesto

| Componente | Tecnología | Motivo |
|---|---|---|
| Escritorio | Tauri 2 + Rust | Shell nativa, archivos y permisos delimitados |
| Frontend | React + TypeScript + Vite | Formularios dinámicos y módulos reutilizables |
| Estilo UI | CSS/Tailwind según convención del proyecto | Interfaz sobria y coherente |
| Estado | Zustand o equivalente ligero | Estado del editor y acciones |
| Formularios | React Hook Form | Listas y validación de entradas |
| Esquemas | Zod | Validación de datos y migraciones controladas |
| Almacenamiento | SQLite vía Rust (`rusqlite` o SQLx, elegir uno) | Persistencia local transaccional |
| PDF | `@react-pdf/renderer` | Generación textual y wrapping |
| Adjuntos PDF | `pdf-lib` | Incrustar modelo estructurado en visual |
| Visor y extracción | `pdfjs-dist` | Vista previa real, adjuntos y texto |
| Reordenar | dnd-kit o equivalente | Drag-and-drop accesible |
| Imagen | Canvas API y/o Rust `image` según medición | Recorte, normalización, compresión |
| Internacionalización | i18next o equivalente ligero | Etiquetas y formatos por locale |
| Iconos | Lucide | UI consistente |
| Pruebas | Vitest, Testing Library, Playwright (frontend), Rust tests, smoke test Tauri en Windows | Cobertura por capas |

Playwright prueba la interfaz web de desarrollo; para el contenedor Tauri real se añadirán pruebas de integración/automatización compatibles con el WebView y plataforma (p. ej., WebDriver si procede). No se asumirá que Playwright controla directamente el ejecutable nativo.

Las versiones concretas se fijarán mediante lockfiles tras un prototipo de compatibilidad; no se exige usar la última release de cada biblioteca. Sin Docker, Redis, PostgreSQL, servicios web ni backend remoto.

### 13.2 Separación por capas

```mermaid
flowchart TD
  UI[Editor y biblioteca React] --> APP[Casos de uso y estado]
  APP --> DOMAIN[Modelo CV + validación + migraciones]
  APP --> PORT[Puerto de persistencia]
  PORT --> RUST[Comandos Tauri Rust]
  RUST --> DB[(SQLite y assets)]
  DOMAIN --> PROJ[Proyecciones visual y ATS]
  PROJ --> PDF[Motor PDF y dos plantillas]
  PDF --> CHECK[Validación de salida]
  CHECK --> PREVIEW[Visor PDF.js]
  CHECK --> EXPORT[Exportación de pareja]
  EXPORT --> RUST
  RUST --> IMPORT[Importador y verificación]
  IMPORT --> DOMAIN
```

### 13.3 Interfaces de casos de uso

- `createCv`, `getCv`, `listCvs`, `saveCv`, `duplicateCv`, `trashCv`, `restoreCv`, `purgeCv`.
- `listRevisions`, `restoreRevision`, `copySectionItems`, `getBaseProfile`.
- `normalizeCv`, `validateCv`, `projectVisual`, `projectAts`, `renderVariant`, `verifyAtsText`.
- `prepareExport`, `commitExportPair`, `lookupExportHash`, `importCv`, `migrateDocument`.
- `normalizePhoto`, `createBackup`, `restoreBackup`.

Los comandos Tauri reciben datos tipados, devuelven errores estructurados y no exponen SQL genérico ni acceso arbitrario a rutas. La lógica de PDF y proyección es comprobable sin UI. Evitar duplicar reglas de visibilidad en ambas plantillas.

### 13.4 ADR y prototipos obligatorios

- ADR-001: stack Tauri y motor PDF.
- ADR-002: plantilla Europass de referencia, recursos, licencias y versiones.
- ADR-003: doble exportación, privacidad e importación ATS limpia.
- ADR-004: persistencia y recuperación ante fallos.
- ADR-005: normalización, fuentes y validación de extracción de texto.
- Prueba de viabilidad antes de desarrollar todos los formularios: render de dos páginas en ambas plantillas; adjuntar y recuperar JSON; extraer texto ATS; abrir en WebView2; validar escritura de dos archivos.

## 14. Modelo de datos y contratos

### 14.1 Modelo de dominio conceptual

```ts
type Id = string;
type Variant = 'visual' | 'ats';
type PartialDate = { year: number; month?: number; day?: number };
type DateRange = { start?: PartialDate; end?: PartialDate; current: boolean };
type Visibility = { enabled: boolean; visual?: boolean; ats?: boolean };

type Personal = {
  fullName: string;
  headline?: string;
  email?: string;
  phone?: string;
  city?: string;
  country?: string;
  links: { id: Id; label: string; url: string; visible: boolean }[];
};

type Photo = {
  assetId: Id;
  crop: { x: number; y: number; width: number; height: number };
  rotation: number;
  brightness: number;
  contrast: number;
  visible: boolean;
};

type EntryBase = { id: Id; order: number; visibility: Visibility };
type Experience = EntryBase & {
  kind: 'experience';
  company: string;
  position: string;
  location?: string;
  dates: DateRange;
  description?: string;
  responsibilities: string[];
  achievements: string[];
  technologies: string[];
  url?: string;
};

type Education = EntryBase & {
  kind: 'education';
  institution: string;
  qualification: string;
  field?: string;
  location?: string;
  dates: DateRange;
  eqfLevel?: number;
  description?: string;
};

type Language = EntryBase & {
  kind: 'language';
  name: string;
  level?: 'native' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  certificate?: string;
};

type CustomEntry = EntryBase & {
  kind: 'custom';
  title?: string;
  subtitle?: string;
  dates?: DateRange;
  paragraphs: string[];
  bullets: string[];
};

// El esquema final añade tipos discriminados de cada sección de §3.
type Section<T extends EntryBase> = {
  id: Id;
  kind: string;
  titleOverride?: string;
  atsCategory?: string;
  order: number;
  visibility: Visibility;
  entries: T[];
};

type CvDocument = {
  id: Id;
  schemaVersion: number;
  revision: number;
  displayName: string;
  locale: string;
  createdAt: string;
  updatedAt: string;
  personal: Personal;
  photo?: Photo;
  summary?: string;
  sections: Section<EntryBase>[];
  templates: { visual: 'europass-style-v1'; ats: 'ats-v1' };
  settings: { visualDensity: 'normal' | 'compact'; manualBreaks: Id[] };
};
```

Este es un borrador de interfaces, no código de producción: implementar unión discriminada exhaustiva de elementos, validación de campos específicos, restricciones de orden, tipos de foto portable y configuración de visibilidad por campo donde resulte necesario. El esquema persistido se validará en cada límite de confianza. La proyección exportada no reutilizará sin filtrar el objeto persistido.

### 14.2 Contrato de exportación

```ts
type ExportVariant = {
  variant: 'visual' | 'ats';
  filename: string;
  bytes: Uint8Array;
  pages: number;
  sha256: string;
  warnings: string[];
};

type ExportPair = {
  revision: number;
  visual: ExportVariant;
  ats: ExportVariant;
};
```

Mantener `bytes` en memoria solo lo necesario; al cruzar el IPC valorar transferencia binaria o escritura gestionada para no duplicar grandes buffers. Usar estados `prepared`, `committing`, `complete`, `failed`, `recovery_required` en operaciones de disco. Registrar resultado por archivo.

### 14.3 Proyecciones

`CvDocument` → `VisibleCv` → `VisualProjection` / `AtsProjection` → bytes. `VisibleCv` excluye contenido oculto; cada variante aplica su política de privacidad y orden. El adjunto visual se construye desde su proyección editable, no desde el documento privado completo. Cada proyección permite construir texto esperado para pruebas.

## 15. Estructura del repositorio

```text
cv-studio/
├── src/
│   ├── app/                  # Inicio, rutas, composición
│   ├── components/           # Componentes comunes
│   ├── features/
│   │   ├── library/
│   │   ├── editor/
│   │   ├── personal-info/
│   │   ├── experience/
│   │   ├── education/
│   │   ├── certifications/
│   │   ├── skills/
│   │   ├── languages/
│   │   ├── projects/
│   │   ├── custom-sections/
│   │   ├── photo-editor/
│   │   ├── history/
│   │   └── settings/
│   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── migrations/
│   │   ├── validation/
│   │   ├── projections/
│   │   └── use-cases/
│   ├── pdf/
│   │   ├── templates/
│   │   │   ├── europass-style-v1/
│   │   │   └── ats-v1/
│   │   ├── renderer/
│   │   ├── pagination/
│   │   ├── preview/
│   │   ├── importer/
│   │   ├── exporter/
│   │   └── ats-validation/
│   ├── storage/              # Puertos y cliente IPC
│   ├── stores/
│   ├── hooks/
│   ├── i18n/
│   └── styles/
├── src-tauri/
│   ├── src/
│   │   ├── commands/
│   │   ├── database/
│   │   ├── assets/
│   │   ├── filesystem/
│   │   ├── backup/
│   │   └── security/
│   ├── capabilities/
│   └── migrations/
├── assets/fonts/             # Fuentes y licencias
├── tests/
│   ├── fixtures/
│   ├── unit/
│   ├── integration/
│   ├── pdf-golden/
│   └── e2e/
├── docs/adr/
├── docs/user-guide.md
├── README.md
└── LICENSE
```

No introducir monorepo ni microservicios salvo necesidad demostrada. Mantener el generador de PDF como módulo aislado y reutilizable para futura versión web.

## 16. Seguridad y privacidad

### 16.1 Controles

- Local-first; sin analytics, telemetría, cuenta, subida de CV ni dependencia de CDN. Fuentes, visor, workers e iconos incluidos localmente.
- CSP restrictiva, permisos Tauri mínimos, no `shell` genérico ni navegación remota en webview. Abrir enlaces HTTP(S) externos solo tras acción del usuario; bloquear esquemas `javascript:`, `file:`, `data:` arbitrarios y otros no permitidos.
- Considerar todos los PDF, JSON, ZIP e imágenes importados como no confiables. Validar firma, tipo, versión, forma, tamaños, profundidad y número de elementos antes de persistir.
- Deshabilitar scripting/acciones activas del visor; no abrir adjuntos automáticamente; no descargar recursos externos de PDF ni ejecutar comandos basados en sus contenidos. Mantener dependencias actualizadas frente a vulnerabilidades.
- Límites de seguridad configurables y medidos: p. ej., PDF 25 MiB, adjunto de datos 10 MiB, imagen de entrada 20 MiB y límite de píxeles decodificados (25 MP), número de páginas/elementos y tiempo de parsing. Estos son límites técnicos, no límites editoriales fijos de experiencia; informar errores sin truncar.
- Protección contra descompresión abusiva, path traversal, enlaces simbólicos inesperados, nombres reservados y escritura fuera del destino autorizado. Si se habilita ZIP de proyectos, validar rutas antes de extraer.
- Minimizar logs: no nombres, emails, fotos, textos, adjuntos ni rutas personales por defecto. Errores diagnósticos sin datos sensibles.
- Eliminar EXIF y no conservar zonas recortadas en PDFs. Auditar que el PDF limpio no contiene datos ocultos, historial o rutas internas.
- Guardado transaccional, backups locales, recuperación de operaciones interrumpidas; protección del directorio de datos mediante permisos del usuario.
- Cifrado en reposo opcional (p. ej., SQLCipher o contenedor cifrado con claves protegidas por el SO), posterior al MVP y previa evaluación. SQLite estándar no implica cifrado; usar BitLocker si se requiere protección del disco mientras no exista cifrado propio.
- No proteger con contraseña el ATS ordinario; el cifrado impediría parsing normal. Ofrecer exportaciones privadas protegidas solo como acción distinta si se implementan.

### 16.2 Riesgos de compartir

Los PDF visuales editables contienen adjuntos recuperables por terceros. Aunque por defecto solo se incluirá lo que aparece en el documento, mostrar aviso claro y opción «Ambos limpios». Los datos ocultos y fotografías sin recortar son exclusivos del proyecto privado. La aplicación no controla cómo una plataforma externa procesa, modifica, conserva o redistribuye los PDF.

## 17. Rendimiento y distribución

| Métrica | Objetivo inicial no medido |
|---|---|
| Inicio en Windows 11 | ~3 s o menos en equipo de referencia |
| RAM en reposo | ~60–150 MB como objetivo, contabilizando WebView2 y procesos asociados |
| CPU en reposo | <1 % sostenido sin tareas activas |
| Render de un CV habitual (1–3 páginas) | ~2 s por variante o menos, tras calentamiento |
| Instalador | ~10–40 MB sin runtime WebView2 redistribuido, sujeto a medición |
| Exportación | Sin bloqueo prolongado de la interfaz |
| Coste de infraestructura | 0 € si no se añaden servicios remotos |

Los valores son objetivos, no garantías. Medir P50/P95 en escenarios de 1, 3 y 10 páginas, arranque frío/caliente, fotos grandes, edición rápida y uso prolongado. No sacrificar calidad PDF por alcanzar métricas.

Distribuir instalador Windows (MSI o NSIS según Tauri), con comprobación de WebView2 y opción de instalación offline si el runtime no está presente. Versión portable posterior, con carpeta de datos explícita y sin suponer que Tauri ofrece portabilidad automática. Firmado de código recomendable; valorar coste y distinguir instalador firmado de no firmado. Actualización manual inicial; updater firmado, opt-in y sin envío de datos de CV en fase futura.

## 18. Pruebas y criterios de aceptación

### 18.1 Matriz funcional y PDF

| ID | Escenario | Resultado verificable |
|---|---|---|
| AC-01 | CV mínimo | Ambas variantes válidas, sin bloques vacíos, una página en fixture mínimo |
| AC-02 | 30 experiencias, educación y proyectos | Páginas suficientes, sin pérdida de contenido ni solapamientos |
| AC-03 | Eliminar gran parte de los elementos | Ambas vistas reducen páginas según su propio layout |
| AC-04 | Experiencia con descripción mayor a una página | Encabezado acompañado, texto completo dividido correctamente |
| AC-05 | Título al borde de página | No queda aislado; política de viudas/huérfanas aplicada |
| AC-06 | Foto grande, recortada, rotada o eliminada | Visual correcto; ATS sin imagen; EXIF y zonas recortadas ausentes de salida |
| AC-07 | Exportar con un clic | Exactamente dos PDF coherentes y presentes en destino; no éxito parcial silencioso |
| AC-08 | Modificar CV durante exportación | Ambos archivos pertenecen a la misma revisión congelada |
| AC-09 | Vista previa frente a exportación | Se muestran los mismos bytes finales de la revisión exportada |
| AC-10 | Reimportar visual propio en instalación nueva | Se recuperan datos visibles, orden, foto exportada y ajustes previstos |
| AC-11 | Reimportar ATS propio con hash local | Se recupera snapshot original si se conserva |
| AC-12 | Reimportar ATS sin base local | Recuperación textual asistida, advertencia clara y revisión de campos; no simular recuperación de foto |
| AC-13 | Exportar/importar repetidamente | Equivalencia semántica de datos del alcance exportado, no exigir igualdad binaria del PDF |
| AC-14 | PDF limpio/externo o editado por terceros | Detección honesta de límites de importación; no destruir proyecto actual |
| AC-15 | Esquemas antiguos/futuros | Migración probada o rechazo controlado sin pérdida |
| AC-16 | PDF/JSON/imágenes corruptos, hostiles o grandes | Límites y errores controlados; sin ejecución ni escritura no autorizada |
| AC-17 | Ocultar una sección y exportar | Ausente en ambos PDF y adjunto visual por defecto |
| AC-18 | ATS text extraction | Campos clave completos, orden semántico, Unicode correcto en PDF.js y extractor independiente |
| AC-19 | PDF ATS sin decoración | Sin foto, imágenes, adjuntos, tablas de layout, cifrado ni texto invisible añadido |
| AC-20 | Español e inglés, tildes y caracteres largos | Etiquetas/fechas apropiadas; sin glifos ausentes ni desbordamientos |
| AC-21 | Cierre inesperado durante autoguardado | Recuperación de última revisión confirmada, estado comprensible |
| AC-22 | Disco lleno, acceso denegado, colisiones de nombres | Sin sobrescritura no autorizada; rollback/reparación e informe de resultado por archivo |
| AC-23 | Backup y restauración | Base consistente, assets e historial recuperables conforme a política |
| AC-24 | Operaciones deshacer/rehacer y reordenación | Estado y ambos PDF se sincronizan correctamente |
| AC-25 | Ejecución sin Internet | Creación, guardado, preview, exportación e importación funcionan localmente |
| AC-26 | Abrir en Edge, Chrome, Adobe Reader | PDFs visualizables, texto seleccionable y enlaces funcionales |
| AC-27 | Teclado, tema oscuro, ventana reducida | Editor usable; aspecto del CV no cambia con el tema |
| AC-28 | Compatibilidad visual de plantilla versionada | Comparación con fixtures golden revisados, sin deriva de márgenes ni tipografía |
| AC-29 | Referencias, enlaces y datos personales excluidos | No aparecen en PDF limpio ni en payload visual por defecto |
| AC-30 | Datos duplicados entre varios CV | Cambiar uno no altera el resto sin acción explícita |

### 18.2 Estrategia de pruebas

- Unitarias: esquemas, fechas, proyecciones, visibilidad, orden, migraciones, nombres de archivo, normalización y validación ATS.
- Integración: CRUD SQLite, snapshots, backups, recuperación por hash, Tauri IPC, dos archivos, errores de disco y exportación/importación round-trip.
- Golden PDF: fixtures sintéticos sin datos reales; render a imagen para comparar layout con tolerancia; inspección de texto, número de páginas, márgenes y links. No comparar bytes completos por timestamps/metadatos variables.
- E2E: crear → editar → foto → exportar ambos → importar → editar → exportar; autoguardado y fallos de permisos.
- Seguridad: entradas manipuladas, archivos sobredimensionados, scripts PDF, path traversal, formatos futuros, corrupción y adjuntos inesperados.
- Accesibilidad: teclado, foco, contraste y lectores de pantalla de la interfaz.
- Rendimiento: medir generación, memoria, arranque, concurrencia de revisiones y uso de caché.
- Validación ATS real: si se dispone de entornos autorizados, probar parsing en varios proveedores sin enviar datos reales innecesariamente. No bloquear el MVP por no tener acceso a todos los ATS ni afirmar compatibilidad no verificada.

## 19. Plan de desarrollo y entregas

Los pesos representan esfuerzo relativo estimado, no progreso realizado. Cada fase puede convertirse en una PR temática. No iniciar dependencias posteriores sin contratos mínimos; agrupar tareas pequeñas dentro de entregas funcionales.

| Fase / PR | Peso | Entregable | Dependencias |
|---|---:|---|---|
| F01 | 7% | Base, ADR, prueba de viabilidad PDF y selección de referencia Europass | — |
| F02 | 9% | Dominio, validación, SQLite, migraciones | F01 |
| F03 | 8% | Biblioteca, navegación, editor base | F02 |
| F04 | 13% | Secciones dinámicas y gestión completa de edición | F02–F03 |
| F05 | 12% | Plantilla visual estilo Europass y fixtures | F01–F02 |
| F06 | 10% | Plantilla ATS, extracción de texto y comprobaciones | F01–F02 |
| F07 | 10% | Paginación robusta, visor real y rendimiento del render | F05–F06 |
| F08 | 11% | Exportación dual, adjunto visual, importación y recuperación | F02, F07 |
| F09 | 4% | Editor y normalización de fotografía | F04–F05 |
| F10 | 5% | Historial, autoguardado, backups y papelera | F02–F04, F08 |
| F11 | 4% | Idiomas y accesibilidad | F03–F07 |
| F12 | 7% | Seguridad, pruebas integrales, instalador y documentación | Todas |
| **Total** | **100%** | **v1.0** | |

### F01 — Fundamentos y decisiones
- [ ] Inicializar Tauri/React/TypeScript, linter, formato y lockfiles.
- [ ] Especificar plantilla visual fija, licencias y muestras de referencia.
- [ ] Probar los dos motores de layout, adjuntos, extracción, WebView2 y persistencia de bytes.
- [ ] Documentar ADR, permisos y requisitos de plataforma.
- [ ] Confirmar que la arquitectura permite funcionamiento offline.

### F02 — Dominio y persistencia
- [ ] Implementar modelo y unión discriminada para secciones; esquemas Zod y contratos IPC.
- [ ] Crear CRUD SQLite, IDs, revisiones, visibilidad, orden y migraciones.
- [ ] Validar fechas, textos, URLs y límites; tests de migraciones.
- [ ] Crear proyecciones Visual/ATS compartiendo reglas comunes.

### F03–F04 — Biblioteca y editor
- [ ] Crear dashboard, navegación, búsqueda, duplicación y configuración.
- [ ] Implementar todos los formularios principales y secciones personalizadas de §3.
- [ ] Añadir, editar, duplicar, borrar, ocultar y reordenar con teclado/ratón.
- [ ] Introducir edición de párrafos/viñetas, validaciones y deshacer/rehacer.
- [ ] Implementar reutilización de datos personales y copiado de elementos.

### F05–F07 — Dos plantillas y vista previa
- [ ] Implementar tokens visuales fijos y fuentes incrustadas.
- [ ] Construir plantilla Europass de referencia y cabeceras de continuación.
- [ ] Construir plantilla ATS sin adornos y con encabezados estándar.
- [ ] Resolver paginación, viudas/huérfanas, bloques extensos, URLs y casos límite.
- [ ] Integrar PDF.js, zoom, navegación, vista de texto y conteo independiente.
- [ ] Añadir debounce, caché, gestión de revisiones y extracción de texto.
- [ ] Crear fixtures golden y validaciones de ambos documentos.

### F08 — Exportación e importación
- [ ] Congelar snapshot y generar ambos PDF en una sola operación lógica.
- [ ] Incorporar adjunto visual limitado a los datos exportados y opción ambos limpios.
- [ ] Implementar registro de hashes, nombres seguros, colisiones, fallos y recuperación.
- [ ] Importar PDF visual y proyecto `.cv`; validar versiones y migraciones.
- [ ] Recuperar ATS por hash y modo textual asistido; informar limitaciones.
- [ ] Implementar flujo de importación no destructivo con revisión.

### F09 — Fotografía
- [ ] Importar, validar, normalizar y eliminar metadatos.
- [ ] Recortar, rotar, ajustar zoom, posición, brillo y contraste.
- [ ] Comprimir y almacenar assets; incluir exclusivamente recorte visible en visual.
- [ ] Verificar ausencia de imagen y datos de foto en ATS limpio.

### F10 — Historial y backups
- [ ] Autoguardado y gestión de conflictos por revisión.
- [ ] Historial, snapshots de exportación, restauración y retención.
- [ ] Backup local consistente, importación/exportación de proyecto y papelera.
- [ ] Recuperar tras cierre inesperado y comprobar integridad de assets.

### F11 — Idiomas y accesibilidad
- [ ] Localizar interfaz y encabezados ES/EN; fechas y niveles CEFR.
- [ ] Añadir navegación por teclado, etiquetas accesibles, contraste y foco.
- [ ] Verificar Unicode y fuentes; pruebas con contenido internacional.

### F12 — Cierre, seguridad y distribución
- [ ] Revisar CSP, permisos, importación no confiable, logs y privacidad de outputs.
- [ ] Ejecutar matriz AC, pruebas golden, integraciones y smoke tests Windows.
- [ ] Medir métricas de rendimiento y optimizar problemas reales.
- [ ] Generar instalador, documentar WebView2 y funcionamiento sin conexión.
- [ ] Publicar manual, ejemplos sintéticos, política de datos, licencias y changelog.

### 19.1 Hitos

- **H0 — Viabilidad:** modelo mínimo → dos PDF de varias páginas → importar visual. Cerrar antes de ampliar UI.
- **H1 — MVP:** editor de campos principales y secciones dinámicas, foto básica, guardado, doble preview, exportación dual, importación visual y recuperación local de ATS; sin cuenta ni red.
- **H2 — Beta:** todas las secciones, importación asistida ATS, validaciones, migraciones, backups, accesibilidad e idiomas.
- **H3 — v1.0:** pruebas de aceptación superadas, instalador Windows, documentación y límites explícitos.

## 20. Estimación y definición de terminado

Estimaciones orientativas para una persona familiarizada con el stack, sin afirmar tiempos de entrega ni rendimiento medido:

| Alcance | Esfuerzo aproximado |
|---|---:|
| MVP con dos plantillas y exportación/importación básica | 40–65 h |
| v1.0 completa incluyendo pruebas y seguridad | 80–130 h totales |
| Ampliaciones avanzadas (DOCX, IA, sincronización, etc.) | 140–220+ h totales según alcance |

La fidelidad visual de una plantilla oficial exacta, interoperabilidad oficial, etiquetado accesible avanzado y compatibilidad real con ATS concretos pueden requerir trabajo adicional. No se incluyen servicios externos ni suscripciones; firma de código y pruebas con herramientas externas pueden tener coste.

**Definición de terminado v1.0:** todos los requisitos principales y checks de aceptación aplicables de §18 pasan; los dos PDF se generan de forma coherente desde el mismo snapshot; el contenido no se pierde al paginar; el visual permite reimportar su información exportada; el ATS es limpio, lineal y verificable por extracción; el almacenamiento y la recuperación local funcionan sin red; el instalador y las limitaciones de privacidad, ATS y Europass están documentados.

## 21. Ampliaciones futuras

Mantenerlas independientes para no complicar la versión inicial:

| Prioridad posterior | Funcionalidad | Alcance |
|---|---|---|
| Alta | DOCX ATS y TXT | Alternativas cuando un portal no acepte PDF; no sustituir la pareja PDF predeterminada |
| Alta | Importación Europass oficial | Detectar formatos estructurados oficiales, comprobar versiones, licencias e interoperabilidad real |
| Alta | Base reutilizable de experiencias | Perfil maestro y selección por CV, con control de cambios |
| Media | Importar DOCX/PDF externos | Extracción asistida, mapeo manual y OCR opcional, nunca recuperación garantizada |
| Media | Carta de presentación | Plantilla uniforme con datos reutilizables |
| Media | Comparación de CV y ofertas | Palabras clave, diferencias de versiones y recomendaciones basadas en datos reales |
| Media | Corrector ortográfico local | Diccionarios offline, idiomas y sugerencias no destructivas |
| Media | Traducción asistida | Crear copia en otro idioma conservando original y revisión humana |
| Media | IA local (p. ej., RustOllama) | Mejorar redacción y resumir con consentimiento, sin inventar logros ni requerir servicio remoto |
| Media | Gestor de candidaturas | Empresas, ofertas, CV utilizado, entrevistas y estado |
| Media | Versión portable | Datos junto al ejecutable o carpeta seleccionada; probar permisos y WebView2 |
| Baja | Linux/macOS, versión PWA | Reutilizar dominio y motor; adaptadores de almacenamiento e IPC |
| Baja | NAS/WebDAV/sincronización | Opt-in, cifrado y resolución de conflictos; sin nube obligatoria |
| Baja | Portfolio HTML | Publicación explícita de datos visibles, revisión previa |
| Baja | Más plantillas reconocidas | Solo si se desea ampliar la identidad visual fija; versionar y preservar diseños antiguos |
| Baja | Edición avanzada de imagen | Eliminar fondo localmente y controles adicionales |
| Baja | PDF/UA o PDF/A | Evaluar soporte de herramientas, validación y certificación antes de anunciar cumplimiento |

## 22. Riesgos y decisiones pendientes

| Riesgo / decisión | Mitigación |
|---|---|
| Europass ofrece varias plantillas; no hay una única apariencia | Seleccionar y documentar una referencia exacta; conservar una sola variante fija en v1 |
| Licencias, marcas y afiliación oficial | No usar logo ni declararse oficial sin autorización/verificación; usar «estilo Europass» |
| ATS heterogéneos y requisitos de archivo distintos | Plantilla conservadora, extracción local, advertencias honestas y futura salida DOCX/TXT |
| ATS limpio no puede recuperar datos ausentes | Hash local, visual editable portable y `.cv` opcional; importación textual asistida con revisión |
| Adjuntos del visual pueden ser eliminados o rechazados por portales | Exportación de ambos limpios y backup `.cv` recomendado |
| Paginación de bloques largos y fuentes | Spike temprano, fixtures extensos, tests golden y extracción de texto |
| Dependencias PDF y ataques a archivos importados | Límites, parser aislado cuando sea viable, CSP y actualización de dependencias |
| Operación de dos archivos no atómica | Preparación previa, temporales, rollback de mejor esfuerzo, registro y recuperación |
| Complejidad por exceso de funciones | MVP primero; ampliaciones opcionales; sin servidor ni diseño libre |
| Rendimiento y tamaño aún no medidos | Métricas como objetivos, no promesas; benchmark en equipo de referencia |

Pendiente de elección explícita del usuario antes de cerrar diseño: nombre definitivo, variante oficial Europass tomada como referencia, política de uso de marca/recursos y licencia de código. Este plan propone Windows/Tauri, A4, español/inglés y privacidad local como defaults reversibles de arquitectura; no se ha creado ni probado la aplicación.

## 23. Referencias

Consultadas el 14 de diciembre de 2026; sirven para fundamentar el diseño, no para certificar el software futuro.

- **R1 — Europass, Comisión Europea:** [Crear tu CV Europass](https://europass.europa.eu/es/create-europass-cv). Reconocimiento del formato en Europa y editor oficial.
- **R2 — Europass:** [Preguntas frecuentes](https://europass.europa.eu/es/faq?page=1). Opciones de CV y plantillas visuales.
- **R3 — Europass:** [Condiciones de uso](https://europass.europa.eu/es/about-europass/condiciones-de-uso). Revisar junto a las condiciones de reutilización de recursos concretos antes de usar marcas o diseños oficiales.
- **R4 — Greenhouse Support:** [Unsuccessful resume parse](https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse). Ejemplos de formatos que dificultan el parsing, incluidos diseños complejos y contacto en cabeceras/cajas.
- **R5 — Greenhouse Support:** [Supported formats for resumes, cover letters and other candidate uploads](https://support.greenhouse.io/hc/en-us/articles/360052218132-Supported-formats-for-resumes-cover-letters-and-other-candidate-uploads). Ejemplo de requisitos de formatos de un ATS concreto; otros pueden diferir.
- **R6 — React-pdf:** [Page wrapping](https://react-pdf.org/docs/v4/advanced/page-wrapping). Comportamiento y limitaciones de la paginación.
- **R7 — pdf-lib:** [PDFDocument API](https://pdf-lib.js.org/docs/api/classes/pdfdocument). Adjuntos PDF mediante `attach`.
- **R8 — Mozilla PDF.js:** [API PDFDocumentProxy](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFDocumentProxy.html) y [PDFPageProxy](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFPageProxy.html). Recuperación de adjuntos, render y extracción de texto; fijar y comprobar versión concreta.
- **R9 — Europass:** [Common European Framework of Reference for Language skills](https://europass.europa.eu/en/common-european-framework-reference-language-skills). Niveles de competencias lingüísticas.

---

**Resultado previsto:** un programa local sencillo en el uso, con un único CV editable y dos salidas PDF coherentes: una profesional de referencia Europass y otra mínima optimizada para lectura ATS, cada una paginada automáticamente y con mecanismos de recuperación explícitos.
