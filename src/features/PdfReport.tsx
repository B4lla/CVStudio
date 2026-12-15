import type {Rendered} from '../pdf/renderer';
import {useUi} from './i18n';

export function PdfReport({result}:{result:Rendered}){
 const {t}=useUi();
 const {audit,geometryAudit,structure}=result;
 return <details className="pdfReport">
  <summary>{t('Informe del PDF')}</summary>
  {audit&&<p><strong>{audit.passed?t('Texto verificado en orden'):t('Revisión de texto necesaria')}</strong> · {audit.matched} / {audit.expected}
   {audit.missing.length>0&&<small> · {audit.missing.join(', ')}</small>}
  </p>}
  <dl>
   <dt>{t('Idioma')}</dt><dd>{structure.language}</dd>
   <dt>{t('Productor')}</dt><dd>{structure.producer}</dd>
   <dt>XMP</dt><dd>{String(structure.hasXmp)}</dd>
   <dt>{t('Fuentes / sin incrustar / sin mapa Unicode')}</dt><dd>{structure.fontCount} / {structure.missingEmbeddedFonts.length} / {structure.missingUnicodeMaps.length}</dd>
   <dt>{t('Imágenes / anotaciones')}</dt><dd>{structure.imageCount} / {structure.annotationCount}</dd>
   <dt>{t('Adjuntos')}</dt><dd>{structure.attachments.join(', ')||'—'}</dd>
   <dt>{t('Árbol de estructura')}</dt><dd>{String(structure.tagged)}</dd>
   <dt>{t('Campos de firma')}</dt><dd>{String(structure.signatureFields)}</dd>
   {geometryAudit&&<><dt>{t('Orden de lectura geométrico')}</dt><dd>{geometryAudit.matched} / {geometryAudit.expected}</dd></>}
   <dt>A4</dt><dd>{String(structure.a4)}</dd>
  </dl>
  <small>{t('No garantiza la puntuación ni compatibilidad de sistemas ATS externos.')}</small>
 </details>;
}
