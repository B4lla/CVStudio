import {layoutVisual} from './visual-layout.ts';
import {expectedRenderedContent} from '../core/projection.ts';
import {sectionBreaks,summaryLabel} from '../core/projection.ts';
import type {Projected} from '../core/projection.ts';
import {layoutTokens} from '../core/pdf-layout.ts';
export const A4={width:595.28,height:841.89};
export type Weight='regular'|'bold';
export type FontFamily='display';
export type Role='H1'|'H2'|'H3'|'P'|'Artifact';
export type Measure=(text:string,weight:Weight,size:number,family?:FontFamily)=>number;
export type TextLine={type:'text';text:string;x:number;y:number;width:number;size:number;weight:Weight;family?:FontFamily;color:string;role:Role;group:number;url?:string};
export type ContactIcon='email'|'phone'|'location';
export type Mark={type:'brandmark';x:number;y:number;width:number;height:number}|{type:'rule';x:number;y:number;width:number;color:string;thickness?:number}|{type:'photo';x:number;y:number;width:number;height:number;radius?:number;borderColor?:string;borderWidth?:number}|{type:'rect';x:number;y:number;width:number;height:number;color:string}|{type:'contactIcon';icon:ContactIcon;x:number;y:number;color:string};
export type LayoutPage={items:(TextLine|Mark)[];columns?:{split:number;headerBottom:number;bottom:number}};
export type CvLayout={pages:LayoutPage[];warnings:string[];sidebar?:true};
const normalize=(text:string)=>{if([...text].some(c=>/[\p{Cc}\p{Cf}]/u.test(c)&&!['\n','\r','\t'].includes(c)))throw new Error('Carácter de control no compatible con PDF');return text.normalize('NFC').replace(/\r\n?/g,'\n').replace(/[\t\p{Zs}]+/gu,' ');};
/** Measured line breaking. Never truncate or split a meaningful token such as a URL or email. */
export function wrapText(text:string,width:number,size:number,weight:Weight,measure:Measure,family?:FontFamily,splitLongTokens=false){
 const result:{text:string;size:number;width:number}[]=[];
 for(const paragraph of normalize(text).split('\n')){
  const words=paragraph.trim().split(/\s+/u).filter(Boolean);let line='';
  const flush=()=>{if(line){result.push({text:line,size,width:measure(line,weight,size,family)});line='';}};
  for(const word of words){
   const next=line?`${line} ${word}`:word;
   if(measure(next,weight,size,family)<=width){line=next;continue;}
   flush();
   const measured=measure(word,weight,size,family);
   if(measured<=width){line=word;continue;}
   if(splitLongTokens){
    for(const char of word){
     if(measure(line+char,weight,size,family)>width)flush();
     line+=char;
    }
    flush();
    continue;
   }
   const smaller=Math.floor(size*width/measured*10)/10;
   if(smaller<8.5)throw new Error(`Token demasiado largo para la página: ${word.slice(0,40)}…`);
   result.push({text:word,size:smaller,width:measure(word,weight,smaller,family)});
  }
  flush();
 }
 return result;
}
export function layoutCv(p:Projected,measure:Measure,design?:'europass'):CvLayout{
 const visual=p.variant==='visual';
 const normal=visual?layoutVisual(p,measure,false,design):layoutLinear(p,measure);
 // Reclaim whitespace only if the entire second page can be avoided. No type
 // shrinking, changed content, reordered fields, or compression of long CVs.
 if(!design&&(!visual||p.density!=='compact')&&normal.pages.length===2&&normal.pages[1].items.filter(i=>i.type==='text'&&i.role!=='Artifact').length<=14){
  const tighter=visual?layoutVisual(p,measure,true,design):layoutLinear(p,measure,true);if(tighter.pages.length===1)return tighter;
 }
 return normal;
}
function layoutLinear(p:Projected,measure:Measure,tight=false):CvLayout{
 const t=layoutTokens(p),visual=p.variant==='visual',width=A4.width-2*t.margin,limit=A4.height-t.bottom;
 const pages:LayoutPage[]=[{items:[]}],warnings:string[]=[];let y=t.top,group=0;let page=()=>pages[pages.length-1];
 const content=()=>page().items.some(x=>x.type==='photo'||x.type==='text'&&x.role!=='Artifact');
 const nextPage=()=>{if(!content())return;if(pages.length>=100)throw new Error('El CV supera 100 páginas');pages.push({items:[]});y=t.top;};
 const ensure=(height:number)=>{if(y+height>limit&&content())nextPage();};
 const lineHeight=(size:number)=>size*(visual?(p.density==='compact'?1.36:1.40):tight?1.40:Math.max(1.40,t.leading));
 type Opt={size?:number;weight?:Weight;color?:string;role?:Role;url?:string;x?:number;width?:number;gap?:number;prefix?:string};
 const lines=(text:string,o:Opt={})=>wrapText((o.prefix??'')+text,(o.width??width)-(o.prefix?measure(o.prefix,o.weight??'regular',o.size??t.body):0),o.size??t.body,o.weight??'regular',measure,undefined,true);
 const height=(text:string,o:Opt={})=>text.trim()?lines(text,o).reduce((a,l)=>a+lineHeight(l.size),0)+(o.gap??0):0;
 const put=(text:string,o:Opt={})=>{
  if(!text.trim())return;const ls=lines(text,o),gid=++group;let i=0;
  while(i<ls.length){const l=ls[i],remaining=ls.length-i;const h=lineHeight(l.size);if(remaining===2&&y+h+lineHeight(ls[i+1].size)>limit&&content())nextPage();ensure(h);
   if(l.size<(o.size??t.body))warnings.push('Se ha reducido una palabra larga sin partirla.');
   page().items.push({type:'text',text:l.text,x:(o.x??t.margin)+(i>0&&o.prefix?measure(o.prefix,o.weight??'regular',l.size):0),y:y+l.size*1.08,width:l.width,size:l.size,weight:o.weight??'regular',color:o.color??'#111111',role:o.role??'P',group:gid,...(o.url?{url:o.url}:{})});y+=h;i++;
  }y+=o.gap??0;
 };
 const photo=p.photo&&visual;const headerWidth=photo?width-t.photoWidth-14:width;
 const headerStart=y;
 if(photo)page().items.push({type:'photo',x:A4.width-t.margin-t.photoWidth,y,width:t.photoWidth,height:t.photoHeight});
 put(p.name,{size:t.name,weight:'bold',color:t.accent,role:'H1',width:headerWidth,gap:2});
 put(p.headline,{size:12.5,width:headerWidth,gap:tight?3:6,color:'#36454F'});
 // Keep short contact fields on the same baseline in their original order.
 // This is a single header row, not a second content column. Long links wrap normally.
 const contactSize=10,contactGap=15;let rowX=t.margin,rowUsed=false;
 const flushContact=()=>{if(rowUsed)y+=lineHeight(contactSize)+2;rowX=t.margin;rowUsed=false;};
 for(const l of p.contact){const value=`${l.label?l.label+': ':''}${l.text}`,ls=wrapText(value,headerWidth,contactSize,'regular',measure,undefined,true);
  if(ls.length!==1||ls[0].size!==contactSize){flushContact();put(value,{size:contactSize,width:headerWidth,gap:1});continue;}
  const line=ls[0];if(rowUsed&&rowX+line.width>t.margin+headerWidth)flushContact();if(!rowUsed)ensure(lineHeight(contactSize));
  page().items.push({type:'text',text:line.text,x:rowX,y:y+contactSize*1.08,width:line.width,size:contactSize,weight:'regular',color:'#36454F',role:'P',group:++group});
  rowX+=line.width+contactGap;rowUsed=true;
 }flushContact();
 if(photo&&pages.length===1)y=Math.max(y,headerStart+t.photoHeight);y+=visual?5:tight?4:7;
 const headingOpt:Opt={size:t.section,weight:'bold',color:t.accent,role:'H2',gap:tight?2:3};
 const sectionGap=visual?(p.density==='compact'?6:8):tight?6:t.sectionGap;const entryGap=visual?(p.density==='compact'?4:6):tight?5:t.entryGap;
 const heading=(title:string,keep:number)=>{ensure(sectionGap+height(title,headingOpt)+5+keep);if(content())y+=sectionGap;put(title,headingOpt);page().items.push({type:'rule',x:t.margin,y:y-1,width,color:'#B8BEC3',thickness:.45});y+=tight?3:4;};
 const titleOpt:Opt={size:11.2,weight:'bold',role:'H3',gap:1};const detailOpt:Opt={size:10.2,color:'#39454F',gap:tight?1:2};const dateOpt:Opt={size:10,color:t.muted,gap:1};
 const blockKeep=(b:Projected['sections'][number]['blocks'][number])=>Math.min(180,(b.title?height(b.title,titleOpt):0)+(visual?height(b.details??'',detailOpt)+height(b.period??'',dateOpt):height(b.subtitle,detailOpt))+(b.lines.length?lineHeight(t.body)*Math.min(2,lines(b.lines[0].text).length):0));
 if(p.summary){heading(summaryLabel(p.locale),lineHeight(t.body)*2);put(p.summary,{gap:3});}
 for(const s of p.sections){const breaks=sectionBreaks(p,s);if(breaks.beforeSection)nextPage();const smallSection=s.blocks.reduce((sum,b)=>sum+height(b.title,titleOpt)+(visual?height(b.details??'',detailOpt)+height(b.period??'',dateOpt):height(b.subtitle,detailOpt))+b.lines.reduce((h,l)=>h+height(l.text,{prefix:l.bullet?(visual?'• ':'- '):undefined,width:l.bullet?width-4:undefined,gap:2}),0)+entryGap,0);heading(s.title,!breaks.beforeEntries.size&&smallSection<=135?Math.max(blockKeep(s.blocks[0]),smallSection-entryGap):blockKeep(s.blocks[0]));for(const [index,b] of s.blocks.entries()){if(breaks.beforeEntries.has(b.id))nextPage();ensure(blockKeep(b));put(b.title,titleOpt);if(visual){put(b.details??'',detailOpt);put(b.period??'',dateOpt);}else put(b.subtitle,detailOpt);for(const l of b.lines)put(l.text,{prefix:l.bullet?(visual?'• ':'- '):undefined,x:l.bullet?t.margin+4:undefined,width:l.bullet?width-4:undefined,url:visual?l.url:undefined,gap:tight?1:2});if(index<s.blocks.length-1)y+=entryGap;}}
 if(visual&&pages.length>1){for(const [i,pg] of pages.entries()){if(i){const label=wrapText(p.name,width,8,'regular',measure)[0];if(label)pg.items.unshift({type:'text',text:label.text,x:t.margin,y:26,width:label.width,size:label.size,weight:'regular',color:'#617486',role:'Artifact',group:0});}const text=`${i+1}/${pages.length}`,w=measure(text,'regular',8);pg.items.push({type:'text',text,x:A4.width-t.margin-w,y:A4.height-21,width:w,size:8,weight:'regular',color:'#617486',role:'Artifact',group:0});}}
 return {pages,warnings:[...new Set(warnings)]};
}

/** Verify every visible logical field, including duplicates, in reading order. */
export function layoutMatchesProjection(p:Projected,layout:CvLayout,design?:'europass'){
 const normalize=(text:string)=>text.normalize('NFC').replace(/\s+/gu,' ').trim();
 const groups=new Map<number,string[]>();
 for(const pg of layout.pages)for(const item of pg.items)if(item.type==='text'&&item.role!=='Artifact'){const list=groups.get(item.group)??[];list.push(item.text);groups.set(item.group,list);}
 const canonical=layout.sidebar?(value:string)=>normalize(value).replace(/\s/gu,''):normalize;
 const actual=[...groups.entries()].sort(([a],[b])=>a-b).map(([,parts])=>canonical(parts.join(' ')));
 const expected=expectedRenderedContent(p,design).map(canonical);
 return actual.length===expected.length&&actual.every((value,i)=>value===expected[i]||(/\S{40,}/u.test(expected[i])&&value.replace(/\s/gu,'')===expected[i].replace(/\s/gu,'')));
}
