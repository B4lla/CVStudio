import {catalog,kinds} from './catalog.ts';
import type {Kind} from './catalog.ts';
import {newCv,newSection,newEntry} from './model.ts';
import type {CvDocument,Entry} from './model.ts';
export type PdfIdentity={creator?:string;producer?:string;title?:string};
export type Recovery={document:CvDocument;warnings:string[];rawText:string;recognizedHeadings:number};
const clean=(s:string)=>s.normalize('NFKC').trim();
const normalize=(s:string)=>clean(s).toLocaleLowerCase('en-GB');
const headings=new Map<string,{kind:Kind|'summary';lang:'es-ES'|'en-GB'}>();
for(const kind of kinds){headings.set(normalize(catalog[kind].es),{kind,lang:'es-ES'});headings.set(normalize(catalog[kind].en),{kind,lang:'en-GB'});}
headings.set('perfil profesional',{kind:'summary',lang:'es-ES'});headings.set('professional profile',{kind:'summary',lang:'en-GB'});
/** Conservative, lossy recovery; never claims the metadata authenticates the PDF. */
export function recoverKnownText(lines:string[],meta:PdfIdentity):Recovery {
 if(meta.creator!=='CV Studio'||meta.producer!=='CV Studio')throw new Error('PDF sin metadatos reconocibles de CV Studio; no se admite la importación textual general.');
 const cleanLines=lines.map(clean).filter(Boolean);const rawText=cleanLines.join('\n');
 if(!rawText||rawText.length>250_000||cleanLines.length>5000)throw new Error('Texto PDF vacío o demasiado extenso para la recuperación asistida.');
 const title=clean(meta.title??'').replace(/\s+/gu,' ');let titleEnd=0;
 if(title&&title.length<=12000){for(let i=1;i<=Math.min(16,cleanLines.length);i++){const prefix=cleanLines.slice(0,i).join(' ').replace(/\s+/gu,' ');if(prefix===title){titleEnd=i;break;}if(!title.startsWith(prefix+' '))break;}}
 if(!titleEnd)throw new Error('No se reconoce la cabecera del PDF propio.');
 const matches=cleanLines.slice(titleEnd).map(l=>headings.get(normalize(l))).filter(x=>x!==undefined);
 if(!matches.length)throw new Error('No se reconocen encabezados estándar de CV Studio.');
 const es=matches.filter(m=>m.lang==='es-ES').length;
 const cv=newCv('CV recuperado (revisar)',es>=matches.length-es?'es-ES':'en-GB');cv.personal.fullName=title;
 const warnings=['Recuperación parcial, no autenticada: los metadatos se pueden modificar.','Los bloques conservan texto, no campos de experiencia, fechas ni empresas reconstruidos. Revisa y reorganiza antes de exportar.','No se recuperan fotografía, datos ocultos, orden interno ni preferencias.'];
 let group:{kind:Kind|'summary'|'header';label:string;lines:string[]}={kind:'header',label:'Cabecera sin clasificar',lines:[]};
 const groups=[group];for(const line of cleanLines.slice(titleEnd)){const h=headings.get(normalize(line));if(h){group={kind:h.kind,label:line,lines:[]};groups.push(group);}else group.lines.push(line);}
 function chunkText(text:string):string[]{const chars=text;const out:string[]=[];for(let i=0;i<chars.length;){let end=Math.min(i+10000,chars.length);while(end>i+8000&&end<chars.length&&chars[end-1]!=='\n'&&chars[end-1]!==' ')end--;if(end<chars.length&&/[\uD800-\uDBFF]/.test(chars[end-1]))end--;out.push(chars.slice(i,end));i=end;}return out;}
 for(const g of groups){let remaining=g.lines;if(g.kind==='header'){remaining=g.lines.filter(line=>{if(!cv.personal.email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(line)){cv.personal.email=line;return false;}if(!cv.personal.phone&&/^\+?[\d ()-]{7,25}$/.test(line)&&line.replace(/\D/g,'').length>=7){cv.personal.phone=line;return false;}return true;});}
 const body=remaining.join('\n');if(!body)continue;if(g.kind==='summary'&&!cv.summary&&body.length<=12000){cv.summary=body;continue;}
 // Use custom blocks to avoid inventing field semantics or asking the user to confirm false consent.
 if(cv.sections.length>=100)throw new Error('Demasiadas secciones recuperadas.');const section=newSection('custom',cv.sections.length);section.titleOverride=g.label;section.atsCategory=g.kind==='header'||g.kind==='summary'||g.kind==='reference'?'custom':g.kind;section.manualOrder=true;
 if(g.kind==='reference'||g.kind==='header')section.visibility.enabled=false;
 for(const part of chunkText(body)){const entry=newEntry('custom',section.entries.length);entry.fields={description:part};section.entries.push(entry as Entry);}
 cv.sections.push(section);}
 warnings.push('Los bloques de cabecera no clasificada y referencias quedan ocultos hasta su revisión.');
 return {document:cv,warnings,rawText,recognizedHeadings:matches.length};
}
