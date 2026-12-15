import {PDFDocument,PDFName,PDFDict,PDFArray,PDFStream} from 'pdf-lib';
import type {Projected} from '../core/projection';
const n=PDFName.of;
const getDict=(d:PDFDict|undefined,key:string)=>d?.lookupMaybe(n(key),PDFDict);
const getArray=(d:PDFDict|undefined,key:string)=>d?.lookupMaybe(n(key),PDFArray);
const value=(d:PDFDict,key:string)=>d.get(n(key))?.toString();
export type StructureReport={language:string;producer:string;attachments:string[];fontCount:number;missingEmbeddedFonts:string[];missingUnicodeMaps:string[];imageCount:number;annotationCount:number;tagged:boolean;hasXmp:boolean;signatureFields:boolean;activeFeatures:string[];a4:boolean;encrypted:boolean;warnings:string[]};
/** Inspect actual resource dictionaries, including nested form XObjects. Not a PDF/A or PDF/UA validator. */
export async function inspectStructure(bytes:Uint8Array,attachments:string[],variant:Projected['variant']):Promise<StructureReport>{
 const d=await PDFDocument.load(bytes,{updateMetadata:false});const catalog=d.catalog;const missingEmbeddedFonts:string[]=[],missingUnicodeMaps:string[]=[],active=new Set<string>(),seenFonts=new Set<PDFDict>(),seenObjects=new Set<PDFStream>();let imageCount=0,annotationCount=0;
 function font(f:PDFDict){if(seenFonts.has(f))return;seenFonts.add(f);const label=value(f,'BaseFont')??`Font ${seenFonts.size}`;const desc=getArray(f,'DescendantFonts');const child=desc?.lookupMaybe(0,PDFDict);const descriptor=getDict(child??f,'FontDescriptor');if(!descriptor||!['FontFile','FontFile2','FontFile3'].some(k=>descriptor.has(n(k))))missingEmbeddedFonts.push(label);if(!f.has(n('ToUnicode')))missingUnicodeMaps.push(label);}
 function resources(r:PDFDict|undefined,depth=0){if(!r)return;if(depth>32)throw new Error('PDF resource nesting exceeds limit');const fonts=getDict(r,'Font');for(const key of fonts?.keys()??[]){const f=fonts?.lookupMaybe(key,PDFDict);if(f)font(f);}const objects=getDict(r,'XObject');for(const key of objects?.keys()??[]){const obj=objects?.lookupMaybe(key,PDFStream);if(!obj||seenObjects.has(obj))continue;seenObjects.add(obj);const type=value(obj.dict,'Subtype');if(type==='/Image')imageCount++;else if(type==='/Form')resources(getDict(obj.dict,'Resources'),depth+1);}}
 for(const key of ['OpenAction','AA','AcroForm','Collection'])if(catalog.has(n(key)))active.add(key);
 const names=getDict(catalog,'Names');if(names?.has(n('JavaScript')))active.add('JavaScript');
 for(const p of d.getPages()){resources(p.node.Resources());if(p.node.has(n('AA')))active.add('page AA');const annots=p.node.Annots();annotationCount+=annots?.size()??0;for(let i=0;i<(annots?.size()??0);i++){const a=annots?.lookupMaybe(i,PDFDict);if(!a)continue;const action=getDict(a,'A');if(a.has(n('AA'))||action&&value(action,'S')!=='/URI')active.add('annotation action');}}
 const signatureFields=d.context.enumerateIndirectObjects().some(([,o])=>o instanceof PDFDict&&(value(o,'FT')==='/Sig'||value(o,'Type')==='/Sig'));
 const a4=d.getPages().every(p=>Math.abs(p.getWidth()-595.28)<1&&Math.abs(p.getHeight()-841.89)<1&&p.getRotation().angle===0);
 const lang=catalog.lookup(n('Lang'));const language=lang&&'decodeText' in lang&&typeof lang.decodeText==='function'?String(lang.decodeText()):'';
 const warnings:string[]=[];if(missingEmbeddedFonts.length)warnings.push('Fuentes no incrustadas: '+missingEmbeddedFonts.join(', '));if(missingUnicodeMaps.length)warnings.push('Fuentes sin mapa ToUnicode: '+missingUnicodeMaps.join(', '));if(!seenFonts.size)warnings.push('No se encontraron fuentes en los recursos PDF.');if(!a4)warnings.push('Páginas no A4 o rotadas.');if(variant==='ats'&&(imageCount||annotationCount))warnings.push('ATS contiene imágenes o anotaciones.');
 const report={language,producer:d.getProducer()??'',attachments,fontCount:seenFonts.size,missingEmbeddedFonts,missingUnicodeMaps,imageCount,annotationCount,tagged:catalog.has(n('StructTreeRoot')),hasXmp:catalog.has(n('Metadata')),signatureFields,activeFeatures:[...active],a4,encrypted:d.isEncrypted,warnings};
 return report;
}
