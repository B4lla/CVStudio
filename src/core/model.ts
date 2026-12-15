import {catalog,kinds,arrayFields} from './catalog.ts';
import type {Kind,Field} from './catalog.ts';
export type Locale = 'es-ES'|'en-GB';
export type Variant = 'visual'|'ats';
export type Visibility = {enabled:boolean;visual?:boolean;ats?:boolean};
export type PartialDate = {year:number;month?:number;day?:number};
export type DateRange = {start?:PartialDate;end?:PartialDate;current:boolean};
export type FieldValue<F extends Field> = F extends 'dates' ? DateRange : F extends typeof arrayFields[number] ? string[] : F extends 'permission' ? boolean : string;
export type Entry<K extends Kind=Kind> = {[P in K]: {id:string;kind:P;order:number;visibility:Visibility;fieldVisibility?:Partial<Record<Field,Visibility>>;fields:Partial<{[F in typeof catalog[P]['fields'][number]]:FieldValue<F>}>}}[K];
export type Section = {id:string;kind:Kind;order:number;visibility:Visibility;titleOverride?:string;atsCategory?:Kind;manualOrder:boolean;entries:Entry[]};
export const personalFields=['headline','email','phone','city','country','address','nationality','workPermit'] as const;
export type PersonalField=typeof personalFields[number];
export type Personal = {fullName:string;nameParts?:{given:string;family:string};headline:string;email:string;phone:string;city:string;country:string;address:string;nationality:string;workPermit:string;fieldVisibility?:Partial<Record<PersonalField,Visibility>>;links:{id:string;label:string;url:string;visible:boolean;visual?:boolean;ats?:boolean}[]};
export type PhotoAdjustments={zoom:number;x:number;y:number;rotation:number;brightness:number;contrast:number};
export type Photo = {dataUrl:string;visible:boolean;source?:{dataUrl:string;adjustments:PhotoAdjustments}};
export type CvDocument = {id:string;schemaVersion:1;revision:number;displayName:string;locale:Locale;createdAt:string;updatedAt:string;personal:Personal;summary:string;summaryVisibility?:Visibility;sections:Section[];photo?:Photo;templates:{visual:'europass-style-v1';ats:'ats-v1'};settings:{visualDensity:'normal'|'compact';manualBreaks:string[]};tags:string[];favorite:boolean;archived:boolean;family?:{id:string;target:string;primary:boolean}};
export const id=()=>crypto.randomUUID();
export const visible=(v:Visibility,variant:Variant)=>v.enabled && v[variant]!==false;
export const blankPersonal=():Personal=>({fullName:'',headline:'',email:'',phone:'',city:'',country:'',address:'',nationality:'',workPermit:'',links:[]});
export function newCv(name='Nuevo CV',locale:Locale='es-ES'):CvDocument {const now=new Date().toISOString();return {id:id(),schemaVersion:1,revision:0,displayName:name,locale,createdAt:now,updatedAt:now,personal:blankPersonal(),summary:'',sections:[],templates:{visual:'europass-style-v1',ats:'ats-v1'},settings:{visualDensity:'normal',manualBreaks:[]},tags:[],favorite:false,archived:false};}
export function newSection(kind:Kind,order:number):Section{return {id:id(),kind,order,visibility:{enabled:kind!=='reference'},manualOrder:false,entries:[]};}
export function newEntry<K extends Kind>(kind:K,order:number):Entry<K>{return {id:id(),kind,order,visibility:{enabled:true},fields:{}} as Entry<K>;}
export function reorder<T extends {order:number}>(items:T[],from:number,to:number):T[]{const sorted=[...items].sort((a,b)=>a.order-b.order);if(from<0||to<0||from>=sorted.length||to>=sorted.length)return sorted;const [item]=sorted.splice(from,1);sorted.splice(to,0,item);return sorted.map((v,order)=>({...v,order}));}
export function duplicateCv(cv:CvDocument,name=`${cv.displayName} (copia)`):CvDocument {const copy=structuredClone(cv);const now=new Date().toISOString();copy.id=id();copy.revision=0;copy.displayName=name;copy.createdAt=copy.updatedAt=now;copy.favorite=false;copy.archived=false;delete copy.family;const ids=new Map<string,string>();copy.sections.forEach(s=>{const old=s.id;s.id=id();ids.set(old,s.id);s.entries.forEach(e=>{const old=e.id;e.id=id();ids.set(old,e.id);});});copy.personal.links.forEach(l=>l.id=id());copy.settings.manualBreaks=copy.settings.manualBreaks.flatMap(old=>ids.has(old)?[ids.get(old)!]:[]);return copy;}
export function isDate(d:PartialDate):boolean {if(!Number.isInteger(d.year)||d.year<1900||d.year>2200)return false;if(d.month===undefined)return d.day===undefined;if(!Number.isInteger(d.month)||d.month<1||d.month>12)return false;return d.day===undefined||(Number.isInteger(d.day)&&d.day>=1&&d.day<=new Date(Date.UTC(d.year,d.month,0)).getUTCDate());}
export function parseDate(input:string):PartialDate|undefined {if(!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(input))return;const [year,month,day]=input.split('-').map(Number);const value={year,...(month===undefined?{}:{month}),...(day===undefined?{}:{day})};return isDate(value)?value:undefined;}
export function dateInput(d?:PartialDate):string{return d?[d.year,d.month,d.day].filter(x=>x!==undefined).map((x,i)=>i?String(x).padStart(2,'0'):String(x)).join('-'):'';}
export function validUrl(value:string):boolean{try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password;}catch{return false;}}
export function fieldsOf(e:Entry):Partial<Record<Field,string|string[]|boolean|DateRange>>{return e.fields;}
export function sortedSections(cv:CvDocument){return [...cv.sections].sort((a,b)=>a.order-b.order);}
export function sortedEntries(s:Section):Entry[]{return [...s.entries].sort((a,b)=>{if(!s.manualOrder&&['experience','internship','education'].includes(s.kind)){const key=(e:Entry)=>{const d=fieldsOf(e).dates as DateRange|undefined;return d?.current?'9999':dateInput(d?.end??d?.start);};const delta=key(b).localeCompare(key(a));if(delta)return delta;}return a.order-b.order;});}
export {catalog,kinds};
