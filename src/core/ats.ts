import type {Projected} from './projection.ts';
import {expectedText} from './projection.ts';
export const normalizeExtracted=(text:string)=>text.normalize('NFKC').replace(/\u00ad/g,'').replace(/\s+/gu,' ').trim();
export type TextAudit={expected:number;matched:number;missing:number[];passed:boolean};
// Ordered substring comparison, not a guarantee of how any proprietary ATS scores a CV.
export function auditText(p:Projected,text:string):TextAudit{const haystack=normalizeExtracted(text);let cursor=0;const lines=expectedText(p).map(normalizeExtracted).filter(Boolean);const missing:number[]=[];for(const [index,line] of lines.entries()){const pos=haystack.indexOf(line,cursor);if(pos<0){missing.push(index+1);continue;}cursor=pos+line.length;}return {expected:lines.length,matched:lines.length-missing.length,missing,passed:missing.length===0};}
export function contentWarnings(p:Projected):string[]{const warnings:string[]=[];if(!p.headline)warnings.push('No se indica un título profesional.');if(!p.contact.length)warnings.push('No hay contacto visible.');if(!p.sections.length)warnings.push('No hay secciones con contenido visible.');if(p.sections.some(s=>s.blocks.some(b=>!b.title&&!b.subtitle)))warnings.push('Hay bloques sin título ni subtítulo; revisa si son suficientemente claros.');return warnings;}
