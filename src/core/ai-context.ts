import type {CvDocument} from './model.ts';
import {project,summaryLabel} from './projection.ts';

export const AI_COPY_LIMIT=2400;
const SECTION_LIMIT=12000;
const SNAPSHOT_LIMIT=50000;

export type AiSection={title:string;text:string};
export type AiContext={format:'cvstudio-ai';version:1;locale:CvDocument['locale'];sections:AiSection[]};

function clip(text:string,limit:number){
 const chars=Array.from(text);
 return {text:chars.length>limit?chars.slice(0,limit).join('').trimEnd():text,size:Math.min(chars.length,limit),clipped:chars.length>limit};
}

export function professionalContext(cv:CvDocument):{context:AiContext;clipped:boolean}{
 const projected=project({...cv,sections:cv.sections.filter(section=>section.kind!=='reference')},'ats');
 const intro=[projected.headline,projected.summary].filter(Boolean).join('\n');
 const sections:AiSection[]=[];
 let remaining=SNAPSHOT_LIMIT,clipped=false;

 function append(title:string,text:string){
  if(!text)return;
  const body=clip(text.replace(/\r\n?/g,'\n'),Math.min(remaining,SECTION_LIMIT));
  const heading=clip(title,80);
  remaining-=body.size;
  clipped||=body.clipped||heading.clipped;
  if(body.text)sections.push({title:heading.text,text:body.text});
 }

 append(summaryLabel(cv.locale),intro);
 for(const section of projected.sections){
  const entries=section.blocks.map(block=>[
   [block.title,block.details,block.period].filter(Boolean).join(' · '),
   ...block.lines.filter(line=>!line.url).map(line=>`${line.bullet?'• ':''}${line.text}`),
  ].filter(Boolean).join('\n'));
  append(section.title,entries.filter(Boolean).join('\n\n'));
 }
 return {context:{format:'cvstudio-ai',version:1,locale:cv.locale,sections},clipped};
}

export function formatAiContext(context:AiContext){
 const full=context.sections.map(section=>`${section.title}\n${section.text}`).join('\n\n');
 return {full,copy:clip(full,AI_COPY_LIMIT)};
}
