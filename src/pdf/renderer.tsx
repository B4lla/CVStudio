import {inspectStructure} from './structure';
import type {StructureReport} from './structure';
import {buildEuropassXml} from '../core/europass';
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import brandmarkUrl from './europass-brandmark.jpg?url';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {project,exportedVisibleDocument} from '../core/projection';
import type {CvDocument,Variant} from '../core/model';
import {auditText,contentWarnings} from '../core/ats';
import type {TextAudit} from '../core/ats';
import {parseCv,validateForExport} from '../core/schema';
import {browserFonts} from './browser-fonts';
import {generatePortablePdf} from './portable-pdf';
import {layoutMatchesProjection} from './layout';
import type {CvLayout} from './layout';
import type {PdfAttachment} from './portable-pdf';
import {columnOrder,contentOrder,geometricOrder,strictText} from './text-extraction';
import {sourceBitmap,renderPhoto,defaultAdjustments} from '../features/photo';
GlobalWorkerOptions.workerSrc=worker;
export type PdfFormat=Variant|'europass';
export type Rendered={variant:PdfFormat;bytes:Uint8Array;pages:number;text:string;warnings:string[];sha256:string;audit?:TextAudit;geometryAudit?:TextAudit;structure:StructureReport};
export const loadPdf=(bytes:Uint8Array)=>getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:false,disableFontFace:false});
export const openPdf=(bytes:Uint8Array)=>loadPdf(bytes).promise;
export async function inspectPdf(bytes:Uint8Array,layout?:CvLayout){
 const doc=await openPdf(bytes);try{if(doc.numPages>100)throw new Error('El PDF supera 100 páginas');
 const pages:string[]=[],geometry:string[]=[],outOfBounds:number[]=[];let replacementCharacters=0;
 for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i),content=await page.getTextContent({disableNormalization:true}),viewport=page.getViewport({scale:1});
 const items=content.items.filter(item=>'str' in item);
 const positioned=items.map(item=>{const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);return {text:item.str,x,y,width:item.width,height:item.height,hasEOL:item.hasEOL};});
 const columns=layout?.pages[i-1]?.columns;
 pages.push(contentOrder(positioned));geometry.push(columns?columnOrder(positioned,columns):geometricOrder(positioned));
 let outside=false;for(const item of positioned){if(!item.text.trim())continue;replacementCharacters+=(item.text.match(/\uFFFD/g)??[]).length;if(item.x< -1||item.y-item.height< -2||item.x+item.width>viewport.width+1||item.y>viewport.height+1)outside=true;}
 if(outside)outOfBounds.push(i);page.cleanup();}
 return {pages:doc.numPages,text:pages.join('\n'),geometricText:geometry.join('\n'),outOfBounds,replacementCharacters,attachments:await doc.getAttachments()};
 }finally{await doc.destroy();}
}
export async function renderVariant(cv:CvDocument,format:PdfFormat,editable=true):Promise<Rendered>{
 const design=format==='europass'?format:undefined;
 const variant=format==='ats'?'ats':'visual';
 const p=project(cv,variant,design);const attachments:PdfAttachment[]=[],warnings:string[]=[];
 let photoJpeg:Uint8Array|undefined;let exportCv=cv;
 if(p.photo){const bitmap=await sourceBitmap(p.photo);try{const jpeg=renderPhoto(bitmap,defaultAdjustments);photoJpeg=Uint8Array.from(atob(jpeg.split(',',2)[1]),c=>c.charCodeAt(0));if(cv.photo)exportCv={...cv,photo:{...cv.photo,dataUrl:jpeg}};}finally{bitmap.close();}}
 if(variant==='visual'&&editable&&!design){
  const envelope={format:'cvstudio',schemaVersion:1,appVersion:'0.13.0',scope:'exported-visible-data',document:exportedVisibleDocument(exportCv)};
  const data=new TextEncoder().encode(JSON.stringify(envelope));if(data.length>10*1024*1024)throw new Error('El adjunto editable supera el límite');
  attachments.push({name:'cvstudio-data.json',data,mime:'application/json',description:'Datos visibles editables de CV Studio'});
 }
 if(variant==='visual'&&(editable||design)){
  const candidate=buildEuropassXml(exportCv,design),xml=new TextEncoder().encode(candidate.xml);
  if(xml.length>10*1024*1024)throw new Error('El XML supera el límite');
  attachments.push({name:'attachment.xml',data:xml,mime:'text/xml',description:design?'XML attachment':'Candidate XML'});
  warnings.push(...candidate.warnings);
 }
 const fonts=await browserFonts(design??(variant==='visual'?'editorial':'noto'));
 let brandJpeg:Uint8Array|undefined;
 if(design){const response=await fetch(brandmarkUrl);if(!response.ok)throw new Error('Europass: no se pudo cargar el logotipo local. Reinstala CV Studio.');brandJpeg=new Uint8Array(await response.arrayBuffer());}
 const {bytes,layout}=generatePortablePdf(p,fonts,{attachments,photoJpeg,brandJpeg,design});warnings.push(...layout.warnings);if(bytes.length>25*1024*1024)throw new Error('PDF demasiado grande');
 const meta=await inspectPdf(bytes,layout),names=Object.keys(meta.attachments??{}),structure=await inspectStructure(bytes,names,variant);
 if(structure.activeFeatures.length||structure.signatureFields||structure.encrypted)throw new Error('Estructura PDF inesperada: contenido activo, firma o cifrado');
 if(names.length!==attachments.length||attachments.some(a=>!names.includes(a.name)))throw new Error('Adjuntos PDF inesperados');
 if(structure.language!==p.locale||!structure.hasXmp||structure.producer!=='CV Studio')throw new Error('Metadatos PDF incoherentes');
 let audit:TextAudit|undefined,geometryAudit:TextAudit|undefined;
 if(variant==='ats'){if(names.length||structure.imageCount||structure.annotationCount)throw new Error('ATS contiene adjuntos, imágenes o anotaciones');audit=auditText(p,meta.text);geometryAudit=auditText(p,meta.geometricText);if(!geometryAudit.passed)warnings.push('El orden geométrico del ATS no coincide con los bloques esperados.');warnings.push(...contentWarnings(p));if(!audit.passed)warnings.push('No se pudo verificar todo el texto ATS en orden. Revisa la extracción antes de exportar.');}
 if(!layoutMatchesProjection(p,layout,design))throw new Error('Exportación bloqueada: contenido de maquetación incompleto.');
 const expected=layout.pages.flatMap(pg=>pg.items.filter(item=>item.type==='text').map(item=>item.text)).join('\n');
 if(meta.pages!==layout.pages.length||meta.outOfBounds.length||meta.replacementCharacters||!structure.a4||!structure.fontCount||structure.missingEmbeddedFonts.length||structure.missingUnicodeMaps.length)throw new Error('Exportación bloqueada: la comprobación de páginas, fuentes, Unicode o límites del texto no ha pasado.');
 if(strictText(meta.text)!==strictText(expected))throw new Error('Exportación bloqueada: el texto extraído del PDF no coincide con la maquetación.');
 if(strictText(meta.geometricText)!==strictText(expected))throw new Error('Exportación bloqueada: el orden geométrico del PDF no coincide con la maquetación.');
 if(variant==='ats'&&(!audit?.passed||!geometryAudit?.passed||!structure.tagged))throw new Error('Exportación ATS bloqueada: texto o etiquetado semántico incorrecto.');
 warnings.push(...structure.warnings);if(meta.pages>10)warnings.push('El CV supera las diez páginas.');if(variant==='ats'&&bytes.length>2_500_000)warnings.push('El ATS supera 2,5 MB; algunas plataformas pueden rechazar su lectura.');
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');return {variant:format,bytes,pages:meta.pages,text:meta.text,warnings,sha256,audit,geometryAudit,structure};
}
export async function renderPair(cv:CvDocument,editable=true){const snapshot=structuredClone(cv);const validation=validateForExport(snapshot);if(validation.errors.length)throw new Error(validation.errors.join(' '));const visual=await renderVariant(snapshot,'visual',editable);const ats=await renderVariant(snapshot,'ats',false);return {visual,ats,warnings:validation.warnings};}
export async function renderEuropass(cv:CvDocument):Promise<Rendered>{
 const snapshot=structuredClone(cv),validation=validateForExport(snapshot);
 if(validation.errors.length)throw new Error(validation.errors.join(' '));
 const pdf=await renderVariant(snapshot,'europass',false);
 return {...pdf,warnings:[...new Set([...validation.warnings,...pdf.warnings])]};
}
export class MissingEditableAttachment extends Error {constructor(){super('No contiene adjunto editable de CV Studio');}}
export async function importOwnPdf(bytes:Uint8Array):Promise<CvDocument>{if(bytes.length>25*1024*1024||new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw new Error('PDF inválido o demasiado grande');const doc=await openPdf(bytes);try{const attachments=await doc.getAttachments();const data=attachments?.['cvstudio-data.json']?.content;if(!data)throw new MissingEditableAttachment();if(data.length>10*1024*1024)throw new Error('Adjunto demasiado grande');const envelope=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));if(envelope.format!=='cvstudio'||envelope.schemaVersion!==1||envelope.scope!=='exported-visible-data')throw new Error('Formato o versión no compatible');return exportedVisibleDocument(parseCv(envelope.document));}finally{await doc.destroy();}}

export async function recoverPdfText(bytes:Uint8Array){
 if(bytes.length>25*1024*1024||new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw new Error('PDF inválido o demasiado grande');
 const doc=await openPdf(bytes);try{
  if(doc.numPages>30)throw new Error('Demasiadas páginas para la recuperación asistida');
  const attachments=await doc.getAttachments();if(attachments&&Object.keys(attachments).length)throw new Error('El PDF contiene adjuntos; no se usará la recuperación textual.');
  const metadata=await doc.getMetadata();const info=metadata.info as Record<string,unknown>;
  if(info.Creator!=='CV Studio'||info.Producer!=='CV Studio')throw new Error('PDF externo o sin metadatos de CV Studio. No se admite una importación exacta; crea un CV nuevo.');
  const lines:string[]=[];let total=0;
  for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);const content=await page.getTextContent();let line='',previousY:number|undefined,previousEnd:number|undefined;
   const flush=()=>{if(line.trim()){total+=line.length;if(total>250000||lines.length>=5000)throw new Error('Demasiado texto PDF');lines.push(line.trim());}line='';};
   for(const item of content.items){if(!('str' in item))continue;const y=item.transform[5],x=item.transform[4];const gap=previousEnd===undefined?0:x-previousEnd;if(previousY!==undefined&&(Math.abs(y-previousY)>2||gap>12||gap< -1))flush();line+=(line&&gap>.35?' ':'')+item.str;previousY=y;previousEnd=x+item.width;if(item.hasEOL)flush();}flush();page.cleanup();}
  const {recoverKnownText}=await import('../core/recovery');return recoverKnownText(lines,{creator:String(info.Creator),producer:String(info.Producer),title:typeof info.Title==='string'?info.Title:undefined});
 }finally{await doc.destroy();}
}
