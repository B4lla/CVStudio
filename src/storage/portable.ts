import {parseCv} from '../core/schema';
import {MAX_PROJECT_BYTES,projectEnvelope,unpackProject} from '../core/workflows';
import type {CvDocument} from '../core/model';
export function encodeProject(cv:CvDocument):Uint8Array{const bytes=new TextEncoder().encode(JSON.stringify(projectEnvelope(parseCv(cv))));if(bytes.length>MAX_PROJECT_BYTES)throw new Error('Proyecto demasiado grande');return bytes;}
export function decodeProject(bytes:Uint8Array):CvDocument{if(bytes.length>MAX_PROJECT_BYTES)throw new Error('Proyecto demasiado grande');return parseCv(unpackProject(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))));}
export function downloadBytes(bytes:Uint8Array,name:string,mime:string){const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
