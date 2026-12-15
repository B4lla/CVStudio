import {duplicateCv,id,isDate} from './model.ts';
import type {CvDocument,PartialDate,DateRange,Section,Entry} from './model.ts';
export function renderKey(cv:CvDocument,editable:boolean):string{return JSON.stringify([editable,{...cv,revision:0,updatedAt:''}]);}
export const MAX_PROJECT_BYTES=10*1024*1024;
export const MAX_PDF_BYTES=25*1024*1024;
export const sameContent=(a?:CvDocument,b?:CvDocument)=>!!a&&!!b&&JSON.stringify({...a,revision:0,updatedAt:''})===JSON.stringify({...b,revision:0,updatedAt:''});
export function rangeIssue(range:DateRange):string|undefined {
 if(range.current&&range.end)return 'Una experiencia actual no puede tener fecha de fin.';
 if(range.start&&!isDate(range.start)||range.end&&!isDate(range.end))return 'Fecha inválida.';
 const lower=(d:PartialDate)=>d.year*10000+(d.month??1)*100+(d.day??1);
 const upper=(d:PartialDate)=>d.year*10000+(d.month??12)*100+(d.day??31);
 if(range.start&&range.end&&lower(range.start)>upper(range.end))return 'La fecha de inicio es posterior a la de fin.';
}
export function copySection(target:CvDocument,section:Section):CvDocument {const s=structuredClone(section);s.id=id();s.order=Math.max(-1,...target.sections.map(x=>x.order))+1;s.entries=s.entries.map(e=>({...e,id:id()}));return {...target,sections:[...target.sections,s]};}
export function copyEntry(target:CvDocument,section:Section,entry:Entry):CvDocument {if(section.kind!==entry.kind)throw new Error('Tipo incompatible');const s=target.sections.find(x=>x.id===section.id);if(!s||s.kind!==entry.kind)throw new Error('Sección de destino no disponible o incompatible');return {...target,sections:target.sections.map(x=>x.id===s.id?{...x,entries:[...x.entries,{...structuredClone(entry),id:id(),order:Math.max(-1,...x.entries.map(e=>e.order))+1}]}:x)};}
export function recoverDraft(draft:CvDocument,base?:CvDocument){if((base?.revision??0)===draft.revision)return {document:draft,base};return {document:duplicateCv(draft,`${draft.displayName} (recuperado)`.slice(0,200)),base:undefined};}
export async function sha256(bytes:Uint8Array):Promise<string>{return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))).map(x=>x.toString(16).padStart(2,'0')).join('');}
export function projectEnvelope(cv:CvDocument){return {format:'cvstudio',schemaVersion:1,appVersion:'0.12.0',scope:'full-project',document:cv};}
export function unpackProject(raw:unknown):unknown {if(!raw||typeof raw!=='object')throw new Error('Archivo de proyecto inválido');const x=raw as Record<string,unknown>;if(x.format!=='cvstudio'||x.schemaVersion!==1||!['full-project','exported-visible-data'].includes(String(x.scope)))throw new Error('Formato o versión de proyecto incompatible');return x.document;}

// Profile copies are explicitly detached from the source CV, with all nested IDs remapped.
export function profileFromCv(cv:CvDocument):CvDocument {const profile=duplicateCv(cv,'Perfil profesional base');profile.tags=[];return profile;}
export function createFromProfile(profile:CvDocument):CvDocument {return duplicateCv(profile,'Nuevo CV desde perfil');}
export function copyPersonal(target:CvDocument,source:CvDocument):CvDocument {return {...target,personal:{...structuredClone(source.personal),links:source.personal.links.map(l=>({...l,id:id()}))}};}
export function copyEntryTo(target:CvDocument,entry:Entry,sectionId?:string):CvDocument {if(sectionId){const dest=target.sections.find(s=>s.id===sectionId);if(!dest)throw new Error('Sección de destino no disponible');return copyEntry(target,dest,entry);}const section:Section={id:id(),kind:entry.kind,order:Math.max(-1,...target.sections.map(s=>s.order))+1,visibility:{enabled:entry.kind!=='reference'},manualOrder:false,entries:[]};return copyEntry({...target,sections:[...target.sections,section]},section,entry);}
