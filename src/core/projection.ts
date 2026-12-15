import {catalog,arrayFields} from './catalog.ts';
import type {Field,Kind} from './catalog.ts';
import {fieldsOf,sortedEntries,sortedSections,validUrl,visible,duplicateCv,personalFields} from './model.ts';
import type {CvDocument,DateRange,Entry,Variant,Locale,Personal,PersonalField,PartialDate} from './model.ts';
export type Line={text:string;url?:string;bullet?:boolean;label?:string;icon?:'email'|'phone'|'location'};
export type Block={id:string;title:string;subtitle:string;details?:string;period?:string;lines:Line[]};
export type Projected={name:string;headline:string;contact:Line[];summary:string;sections:{id:string;kind?:Kind;title:string;blocks:Block[]}[];photo?:string;locale:Locale;variant:Variant;density:'normal'|'compact';manualBreaks:string[]};
const clean=(s:unknown)=>typeof s==='string'?s.trim():'';
const labels={es:{summary:'Perfil profesional',present:'Actualidad',technologies:'Tecnologías',level:'Nivel',credentialId:'Identificador',grade:'Nota',eqfLevel:'EQF',duration:'Duración',certificate:'Acreditación'},en:{summary:'Professional profile',present:'Present',technologies:'Technologies',level:'Level',credentialId:'Credential ID',grade:'Grade',eqfLevel:'EQF',duration:'Duration',certificate:'Certification'}};
export const language=(locale:Locale)=>locale==='es-ES'?'es':'en';
export const summaryLabel=(locale:Locale,design?:'europass')=>design==='europass'?(locale==='es-ES'?'Sobre mí':'About me'):labels[language(locale)].summary;
export function localizedDate(d:PartialDate|undefined,locale:Locale):string{if(!d)return '';if(!d.month)return String(d.year);const date=new Date(Date.UTC(d.year,d.month-1,d.day??1));return new Intl.DateTimeFormat(locale,{year:'numeric',month:'short',...(d.day?{day:'numeric' as const}:{}),timeZone:'UTC'}).format(date);}
export function dateRange(d:DateRange|undefined,locale:Locale){if(!d)return '';return [localizedDate(d.start,locale),d.current?labels[language(locale)].present:localizedDate(d.end,locale)].filter(Boolean).join(' – ');}
function europassDateRange(d:DateRange|undefined,locale:Locale){
 const date=(value:PartialDate|undefined)=>value?[value.day,value.month,value.year].filter(part=>part!==undefined).map(part=>String(part).padStart(2,'0')).join('/'):'';
 const range=[date(d?.start),d?.current?(locale==='es-ES'?'Actualidad':'Current'):date(d?.end)].filter(Boolean);
 return range.length?`[ ${range.join(' - ')} ]`:'';
}
const textFields=(e:Entry,names:Field[])=>names.map(k=>clean(fieldsOf(e)[k])).filter(Boolean).join(' · ');
export function visibleFields(e:Entry,variant:Variant):Entry {const copy=structuredClone(e);const fields=fieldsOf(copy);for(const field of Object.keys(fields) as Field[]){const rule=e.fieldVisibility?.[field];if(field!=='permission'&&rule&&!visible(rule,variant))delete fields[field];}delete copy.fieldVisibility;return copy;}
function block(e:Entry,locale:Locale,variant:Variant,design?:'europass'):Block|null {const filtered=visibleFields(e,variant);const f=fieldsOf(filtered);if(e.kind==='reference'&&f.permission!==true)return null;const lang=language(locale);const t=labels[lang];const title=textFields(filtered,['position','qualification','title','organization']);const details=textFields(filtered,['company','institution','role','subtitle','field','location','modality']);const dates=f.dates as DateRange|undefined;const period=design==='europass'?europassDateRange(dates,locale):dateRange(dates,locale);const subtitle=[details,period].filter(Boolean).join(' | ');const lines:Line[]=[];if(clean(f.description))lines.push({text:clean(f.description)});for(const field of arrayFields){const values=f[field];if(Array.isArray(values)){if(field==='technologies'){const line=values.map(clean).filter(Boolean).join(design==='europass'&&e.kind==='technicalSkill'?' | ':', ');if(line)lines.push({text:design==='europass'&&e.kind==='technicalSkill'?line:`${t.technologies}: ${line}`});}else for(const value of values.map(clean).filter(Boolean))lines.push({text:value,bullet:true});}}
 for(const field of ['level','credentialId','grade','eqfLevel','duration','certificate'] as const){const raw=clean(f[field]);const value=field==='level'&&e.kind==='language'&&raw==='native'?(lang==='es'?'Lengua materna':'Native language'):raw;if(value)lines.push({text:`${t[field]}: ${value}`});}if(clean(f.contact))lines.push({text:clean(f.contact)});if(typeof f.url==='string'&&validUrl(f.url))lines.push({text:f.url,url:f.url});return title||subtitle||lines.length?{id:e.id,title,subtitle,details,period,lines}:null;}
// Address, nationality and work permit remain visual-only regardless of user rules.
const visualOnly=new Set<PersonalField>(['address','nationality','workPermit']);
export function personalForVariant(personal:Personal,variant:Variant):Personal{const copy=structuredClone(personal);const normalizeName=(s:string)=>s.normalize('NFC').trim().replace(/\s+/gu,' ');if(copy.nameParts&&normalizeName(`${copy.nameParts.given} ${copy.nameParts.family}`)!==normalizeName(copy.fullName))delete copy.nameParts;for(const field of personalFields){const rule=personal.fieldVisibility?.[field];if((variant==='ats'&&visualOnly.has(field))||(rule&&!visible(rule,variant)))copy[field]='';}delete copy.fieldVisibility;copy.links=copy.links.filter(l=>l.visible&&l[variant]!==false&&validUrl(l.url));return copy;}
export function summaryForVariant(cv:CvDocument,variant:Variant):string{return cv.summaryVisibility&&!visible(cv.summaryVisibility,variant)?'':cv.summary;}
const europassSections:Partial<Record<Kind,Record<'es'|'en',string>>>={
 education:{es:'Educación y formación',en:'Education and training'},
 language:{es:'Competencias de idiomas',en:'Language skills'},
 technicalSkill:{es:'Competencias',en:'Skills'},
};

export function project(cv:CvDocument,variant:Variant,design?:'europass'):Projected{
 const lang=language(cv.locale),p=personalForVariant(cv.personal,variant);
 const labels=lang==='es'?['Correo','Teléfono','Ubicación','Dirección','Nacionalidad','Permiso de trabajo']:['Email','Phone','Location','Address','Nationality','Work permit'];
 const location=[p.city,p.country].map(clean).filter(Boolean).join(', ');
 let contact:Line[]=[p.email,p.phone,location,...(variant==='visual'?[p.address,p.nationality,p.workPermit]:[])]
  .map((value,index)=>{
   const icon=(['email','phone','location','location'] as const)[index];
   return {text:clean(value),...(variant==='visual'&&index>=3?{label:labels[index]}:{}),...(variant==='visual'&&icon?{icon}:{})};
  }).filter(line=>line.text);
 if(design==='europass'){
  const address=[clean(p.address),location].filter(Boolean).join(', '),email=clean(p.email);
  const emailLink=/^[^\s@?&#%]+@[^\s@?&#%]+\.[^\s@?&#%]+$/u.test(email)?{url:'mailto:'+email}:{};
  contact=([
   {text:address,label:p.address?labels[3]:labels[2],icon:'location'},
   {text:email,label:labels[0],icon:'email',...emailLink},
   {text:clean(p.phone),label:labels[1],icon:'phone'},
   {text:clean(p.nationality),label:labels[4]},
   {text:clean(p.workPermit),label:labels[5]},
  ] satisfies Line[]).filter(line=>line.text);
 }
 for(const link of p.links)if(link.visible&&validUrl(link.url))contact.push({text:[clean(link.label),link.url].filter(Boolean).join(': '),url:link.url});
 const sections=sortedSections(cv).filter(section=>visible(section.visibility,variant)).map(section=>{
  const visualTitle=(design==='europass'?europassSections[section.kind]?.[lang]:undefined)??catalog[section.kind][lang];
  const title=variant==='visual'?(clean(section.titleOverride)||visualTitle):catalog[section.kind==='custom'?(section.atsCategory??'custom'):section.kind][lang];
  const blocks=sortedEntries(section).filter(entry=>visible(entry.visibility,variant))
   .map(entry=>block(entry,cv.locale,variant,design)).filter((entry):entry is Block=>!!entry);
  return {id:section.id,kind:section.kind,title,blocks};
 }).filter(section=>section.blocks.length);
 return {name:clean(p.fullName),headline:clean(p.headline),contact,summary:clean(summaryForVariant(cv,variant)),sections,
  photo:variant==='visual'&&cv.photo?.visible?cv.photo.dataUrl:undefined,locale:cv.locale,variant,
  density:variant==='visual'?cv.settings.visualDensity:'normal',manualBreaks:variant==='visual'?cv.settings.manualBreaks:[]};
}
export function expectedText(p:Projected):string[]{return [p.name,p.headline,...p.contact.map(l=>l.text),...(p.summary?[summaryLabel(p.locale),p.summary]:[]),...p.sections.flatMap(s=>[s.title,...s.blocks.flatMap(b=>[b.title,b.subtitle,...b.lines.map(l=>l.text)])])].filter(Boolean);}
// Portable editable data contains only what the visual variant actually displays.
export function exportedVisibleDocument(cv:CvDocument):CvDocument {const copy=structuredClone(cv);copy.sections=sortedSections(copy).filter(s=>visible(s.visibility,'visual')).map(s=>({...s,manualOrder:true,visibility:{enabled:true,...(s.visibility.ats===false?{ats:false}:{})},entries:sortedEntries(s).filter(e=>visible(e.visibility,'visual')&&block(e,copy.locale,'visual')!==null).map((original,order)=>{const e=visibleFields(original,'visual');const fields=fieldsOf(e);for(const field of Object.keys(fields) as Field[]){const rule=original.fieldVisibility?.[field];if(rule?.ats===false&&field!=='permission')e.fieldVisibility={...e.fieldVisibility,[field]:{enabled:true,ats:false}};}if(typeof fields.url==='string'&&!validUrl(fields.url))delete fields.url;return {...e,order,visibility:{enabled:true,...(e.visibility.ats===false?{ats:false}:{})}};})})).filter(s=>s.entries.length);copy.personal=personalForVariant(cv.personal,'visual');for(const field of personalFields){if(copy.personal[field]&&cv.personal.fieldVisibility?.[field]?.ats===false)copy.personal.fieldVisibility={...copy.personal.fieldVisibility,[field]:{enabled:true,ats:false}};}copy.personal.links=copy.personal.links.map(({visual:_visual,...link})=>link);copy.summary=summaryForVariant(cv,'visual');delete copy.summaryVisibility;if(copy.summary&&cv.summaryVisibility?.ats===false)copy.summaryVisibility={enabled:true,ats:false};if(!copy.photo?.visible)delete copy.photo;else copy.photo={dataUrl:copy.photo.dataUrl,visible:true};copy.tags=[];copy.settings.manualBreaks=copy.settings.manualBreaks.filter(id=>copy.sections.some(s=>s.id===id||s.entries.some(e=>e.id===id)));copy.displayName=copy.personal.fullName.trim()||'CV';return duplicateCv(copy,copy.displayName);}

/** A break before the first visible entry belongs to its section heading.
 * Hidden entries never produce empty pages. The ATS layout ignores manual breaks. */
export function sectionBreaks(p:Projected,section:Projected['sections'][number]){const breaks=new Set(p.variant==='visual'?p.manualBreaks:[]);return {beforeSection:breaks.has(section.id)||!!section.blocks[0]&&breaks.has(section.blocks[0].id),beforeEntries:new Set(section.blocks.slice(1).filter(b=>breaks.has(b.id)).map(b=>b.id))};}

/** Independent expected content for validating the measured layout, excluding page artifacts. */
export const isSidebarSection=(section:Projected['sections'][number])=>section.kind==='technicalSkill'||section.kind==='softSkill'||section.kind==='language'||section.kind==='certification'||section.kind==='course';
export const contactHeading=(p:Projected)=>p.locale==='es-ES'?'Contacto':'Contact';
export function expectedRenderedContent(p:Projected,design?:'europass'):string[]{
 const contact=p.contact.map(l=>`${l.label?l.label+': ':''}${l.text}`);
 const summary=p.summary?[summaryLabel(p.locale,design),p.summary]:[];
 const sectionText=(sections:Projected['sections'])=>sections.flatMap(s=>[s.title,...s.blocks.flatMap(b=>[
  ...(design==='europass'?[b.period??'',b.title,b.details??'']:[b.title,...(p.variant==='visual'?[b.details??'',b.period??'']:[b.subtitle])]),
  ...b.lines.map(l=>`${l.bullet?(p.variant==='visual'?'• ':'- '):''}${l.text}`)
 ])]);
 const body=!design&&p.variant==='visual'?[
  ...(contact.length?[contactHeading(p),...contact]:[]),...sectionText(p.sections.filter(isSidebarSection)),
  ...summary,...sectionText(p.sections.filter(s=>!isSidebarSection(s)))
 ]:[...contact,...summary,...sectionText(p.sections)];
 return [p.name,p.headline,...body].filter(Boolean);
}
