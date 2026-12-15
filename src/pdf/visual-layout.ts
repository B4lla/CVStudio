import {A4,wrapText} from './layout.ts';
import type {ContactIcon,CvLayout,FontFamily,LayoutPage,Measure,Role,Weight} from './layout.ts';
import {contactHeading,isSidebarSection,sectionBreaks,summaryLabel} from '../core/projection.ts';
import type {Block,Projected} from '../core/projection.ts';

type Style={size:number;weight?:Weight;family?:FontFamily;color?:string;role?:Role;gap?:number;url?:string;bullet?:boolean;icon?:ContactIcon};

const editorial={split:222,railInset:23,mainLeft:246,rightInset:31,bottomInset:34,navy:'#081F4D'};
const sidebarGroups=1_000_000;
const bodyGroups=2_000_000;
type Column='sidebar'|'main';

/** Paint the full-height rail first, then emit the name, sidebar and body in reading order. */
export function layoutVisual(p:Projected,measure:Measure,tight=false,design?:'europass'):CvLayout {
 if(design)return layoutFlow(p,measure,tight,design);
 const sidebar=layoutFlow({...p,summary:'',sections:p.sections.filter(isSidebarSection)},measure,tight,undefined,'sidebar');
 const main=layoutFlow({...p,photo:undefined,contact:[],sections:p.sections.filter(s=>!isSidebarSection(s))},measure,tight,undefined,'main');
 const count=Math.max(sidebar.pages.length,main.pages.length);
 const {split,mainLeft,navy}=editorial,right=A4.width-editorial.rightInset;
 const pages=Array.from({length:count},(_,index):LayoutPage=>{
  const items:LayoutPage['items']=[{type:'rect',x:0,y:0,width:split,height:A4.height,color:navy}];
  const rightItems=main.pages[index]?.items??[];
  const header=rightItems.filter(item=>item.type==='text'&&item.group<sidebarGroups);
  if(index&&header.length===0&&p.name){
   const label=wrapText(p.name,right-mainLeft,8.5,'regular',measure)[0];
   if(label)header.push({type:'text',...label,x:mainLeft,y:22,weight:'regular',color:'#495765',role:'Artifact',group:0});
  }
  items.push(...header,...(sidebar.pages[index]?.items??[]));
  items.push(...rightItems.filter(item=>!(item.type==='text'&&item.group<sidebarGroups)));
  if(count>1){
   const text=`${index+1}/${count}`,size=8,width=measure(text,'regular',size);
   items.push({type:'text',text,x:right-width,y:A4.height-17,width,size,weight:'regular',color:'#495765',role:'Artifact',group:0});
  }
  return {items,columns:{split,headerBottom:Math.max(0,...header.map(item=>item.y+.1)),bottom:A4.height-editorial.bottomInset+8}};
 });
 return {pages,sidebar:true,warnings:[...new Set([...sidebar.warnings,...main.warnings])]};
}

function layoutFlow(p:Projected,measure:Measure,tight=false,design?:'europass',column?:Column):CvLayout {
 const europe=design==='europass';
 const sidebar=column==='sidebar';
 const top=europe?71.36:sidebar?27:34;
 const bottom=A4.height-(europe?50:editorial.bottomInset);
 const railRight=148,railWidth=railRight-20;
 const ink=europe?'#404040':sidebar?'#FFFFFF':'#22282C',accent=europe?'#0F2EA3':sidebar?'#FFFFFF':'#24394B';
 const muted=europe?'#565656':sidebar?'#D8E4FA':'#495765',rule=europe?accent:sidebar?'#7993BC':'#A8B3BB';
 const photoWidth=europe?96:138;
 const compact=!europe&&(tight||p.density==='compact');
 const pages:LayoutPage[]=[{items:[]}];
 const margin=()=>europe?160:sidebar?editorial.railInset:editorial.mainLeft;
 const right=()=>europe?572:sidebar?editorial.split-editorial.railInset:A4.width-editorial.rightInset;
 const width=()=>right()-margin();
 const warnings=new Set<string>();
 const lineHeight=(size:number)=>size*(europe?1.3:compact?1.26:1.36);
 const sectionGap=europe?11:compact?7:11,entryGap=europe?18:compact?4:7;
 const bodyStyle:Style={size:europe?10:sidebar?9.4:10.6,gap:europe?3:2,...(europe?{color:muted}:{})};
 const titleStyle:Style={size:europe?11:sidebar?9.7:11.2,weight:'bold',role:'H3',gap:1};
 const detailStyle:Style={size:10,color:muted,gap:2};
 const headingStyle:Style={size:europe?11:sidebar?12:14,weight:'bold',role:'H2',color:europe?ink:accent,...(europe?{}:{family:'display'})};
 const dateStyle:Style={size:10,color:'#6B6B6B'};
 let y=top,group=sidebar?sidebarGroups:0;
 const page=()=>pages[pages.length-1];
 const hasText=()=>page().items.some(item=>item.type==='photo'||item.type==='text'&&item.role!=='Artifact');
 function nextPage(allowEmpty=false){
  if(!hasText()&&!allowEmpty)return;
  if(pages.length>=100)throw new Error('El CV supera 100 páginas');
  pages.push({items:[]});
  y=europe?41.6:38;
 }
 function ensure(height:number){if(y+height>bottom)nextPage();}
 const hanging=(style:Style)=>style.bullet?measure('• ','regular',style.size):0;
 const wrap=(text:string,style:Style,available=width())=>wrapText(
  (style.bullet&&text.trim()?'• ':'')+text,available-hanging(style),style.size,style.weight??'regular',measure,style.family,!europe
 );
 function height(text:string,style:Style,maxLines=Infinity){
  if(!text.trim())return 0;
  return wrap(text,style).slice(0,maxLines).reduce((sum,line)=>sum+lineHeight(line.size),0)+(style.gap??0);
 }
 function draw(line:{text:string;width:number;size:number},style:Style,id:number,x=margin(),baseline=y+line.size*1.04){
  if(line.size<style.size)warnings.add('Se ha reducido una palabra larga sin partirla.');
  page().items.push({
   type:'text',...line,x,y:baseline,weight:style.weight??'regular',color:style.color??ink,
   role:style.role??'P',group:id,...(style.family?{family:style.family}:{}),...(style.url?{url:style.url}:{})
  });
 }
 function put(text:string,style:Style,available=width(),x?:number){
  if(!text.trim())return;
  const lines=wrap(text,style,available),id=++group;
  for(const [index,line] of lines.entries()){
   const next=lines[index+1];
   if(next&&(index===0||index===lines.length-2))ensure(lineHeight(line.size)+lineHeight(next.size));
   ensure(lineHeight(line.size));
   if(index===0&&style.icon)page().items.push({type:'contactIcon',icon:style.icon,x:margin(),y:y+1,color:'#FFFFFF'});
   draw(line,style,id,(x??margin())+(index?hanging(style):0));
   y+=lineHeight(line.size);
  }
  y+=style.gap??0;
 }
 function heading(title:string,keep:number){
  if(europe){
   const lines=sideLines(title,headingStyle);
   if(lines){
    const advance=lines.reduce((sum,line)=>sum+lineHeight(line.size),0);
    ensure(sectionGap+advance+4.4+keep);
    if(hasText())y+=sectionGap;
    page().items.push({type:'rule',x:margin(),y:y+7.6+(advance-lineHeight(lines[0].size))/2,width:width(),color:rule,thickness:.5});
    drawSide(lines,headingStyle);
    y+=4.4;
    return;
   }
  }
  const headingGap=europe?6:compact?2:4;
  ensure(sectionGap+height(title,headingStyle)+headingGap+keep);
  if(hasText())y+=sectionGap;
  const lastLine=wrap(title,headingStyle).at(-1);
  put(title,headingStyle);
  if(europe)page().items.push({type:'rule',x:margin(),y:y+1,width:width(),color:rule,thickness:.5});
  else if(lastLine&&width()-lastLine.width>42){
   const x=margin()+lastLine.width+13;
   page().items.push({type:'rule',x,y:y-lineHeight(lastLine.size)+lastLine.size*.71,width:right()-x,color:rule,thickness:.5});
  }
  y+=headingGap;
 }
 function sideLines(text:string,style:Style){
  try{return wrap(text,style,railWidth);}
  catch{return undefined;}
 }
 function drawSide(lines:ReturnType<typeof wrap>,style:Style){
  const id=++group;
  for(const line of lines){draw(line,style,id,railRight-line.width);y+=lineHeight(line.size);}
 }
 function pairedDetails(block:Block){
  if(europe||sidebar||!block.details||!block.period)return;
  const details=wrap(block.details,detailStyle),period=wrap(block.period,detailStyle);
  if(details.length!==1||period.length!==1)return;
  if(details[0].size!==detailStyle.size||period[0].size!==detailStyle.size||details[0].width+period[0].width+18>width())return;
  return {details:details[0],period:period[0]};
 }
 function detailsHeight(block:Block){
  if(pairedDetails(block))return lineHeight(detailStyle.size)+2;
  return height(block.details??'',detailStyle)+height(block.period??'',detailStyle);
 }
 function putDetails(block:Block){
  const pair=pairedDetails(block);
  if(!pair){put(block.details??'',detailStyle);put(block.period??'',detailStyle);return;}
  ensure(lineHeight(detailStyle.size));
  draw(pair.details,detailStyle,++group);
  draw(pair.period,detailStyle,++group,right()-pair.period.width);
  y+=lineHeight(detailStyle.size)+2;
 }
 const lineStyle=(line:Block['lines'][number]):Style=>({...bodyStyle,bullet:line.bullet,url:line.url});
 function keepEntry(block:Block){
  const first=block.lines[0];
  return Math.min(175,height(block.title,titleStyle)+detailsHeight(block)+(first?height(first.text,lineStyle(first),2):0));
 }

 if(europe){
  page().items.push({type:'brandmark',x:450,y:38,width:122,height:23.4});
 }
 if(!sidebar){
  const photoEnd=p.photo?72+photoWidth:top;
  if(europe&&p.photo)page().items.push({type:'photo',x:38,y:72,width:photoWidth,height:photoWidth,radius:photoWidth/2,borderColor:accent,borderWidth:2});
  const nameStyle:Style={size:europe?16:32,weight:'bold',role:'H1',gap:europe?9.44:2,...(europe?{}:{family:'display',color:accent})};
  if(!europe&&wrap(p.name,nameStyle).length>1){
   nameStyle.size=[28,26,24,22].find(size=>wrap(p.name,{...nameStyle,size}).length<=2)??22;
  }
  put(p.name,nameStyle);
  const headlineStyle:Style={size:europe?11:12.5,color:europe?ink:accent,gap:5};
  put(p.headline,headlineStyle);

  const contactStyle:Style={size:europe?10:9.7,color:muted,gap:europe?7:2};
  let row: {line:ReturnType<typeof wrap>[number];style:Style;icon?:ContactIcon;label?:string;labelWidth:number}[]=[];
  let rowWidth=0;
  const contactGap=europe?4:14;
  const iconSpace=14;
  function drawIcon(icon:ContactIcon,x:number){
   page().items.push({type:'contactIcon',icon,x,y:y+10.4,color:'#0D57A6'});
  }
  function flushContacts(){
   if(!row.length)return;
   const advance=lineHeight(contactStyle.size)+(contactStyle.gap??0);
   ensure(advance);
   let x=margin();
   for(const {line,style,icon,label,labelWidth} of row){
    if(icon){drawIcon(icon,x);x+=iconSpace;}
    const id=++group;
    if(label){draw({text:label,size:style.size,width:labelWidth},{...style,color:ink,weight:'bold',url:undefined},id,x);x+=labelWidth+3;}
    draw(line,style,id,x);x+=line.width+contactGap;
   }
   y+=advance;
   row=[];
   rowWidth=0;
  }
  for(const contact of p.contact){
   const value=`${contact.label?`${contact.label}: `:''}${contact.text}`;
   const style={...contactStyle,url:contact.url,color:contact.url?(europe?'#004594':accent):muted};
   const icon=europe?contact.icon:undefined,inset=icon?iconSpace:0;
   const label=europe&&contact.label?`${contact.label}:`:undefined;
   const labelWidth=label?measure(label,'bold',style.size):0;
   const prefix=label?labelWidth+3:0;
   if(europe&&(icon==='location'||(icon!=='phone'&&row.length)))flushContacts();
   let lines;
   try{lines=wrap(label?contact.text:value,style,width()-inset-prefix);}
   catch{
    flushContacts();
    put(value,style);
    continue;
   }
   if(lines.length!==1||lines[0].size!==style.size||lines[0].width+inset>width()){
    flushContacts();
    if(icon){ensure(lineHeight(style.size));drawIcon(icon,margin());}
    put(value,style,width()-inset,margin()+inset);
    continue;
   }
   const line=lines[0];
   if(row.length&&rowWidth+contactGap+line.width+inset+prefix>width())flushContacts();
   rowWidth+=(row.length?contactGap:0)+line.width+inset+prefix;
   row.push({line,style,icon,label,labelWidth});
   if(icon==='location')flushContacts();
  }
  flushContacts();
  if(pages.length===1)y=Math.max(y,photoEnd);
  if(europe)y=Math.max(y+21,p.photo&&pages.length===1?200.6:0);
  else{
   group=bodyGroups;
   y+=7;
   page().items.push({type:'rule',x:margin(),y,width:width(),color:accent,thickness:.55});
  }
 }else{
  if(p.photo){
   page().items.push({type:'photo',x:(editorial.split-photoWidth)/2,y,width:photoWidth,height:photoWidth,radius:photoWidth/2,borderColor:'#FFFFFF',borderWidth:3});
   y+=photoWidth+10;
  }
  if(p.contact.length){
   heading(contactHeading(p),height(p.contact[0].text,bodyStyle,2));
   for(const contact of p.contact){
    const text=contact.label?`${contact.label}: ${contact.text}`:contact.text;
    const inset=contact.icon?16:0;
    put(text,{...bodyStyle,color:contact.url?accent:muted,url:contact.url,gap:4,icon:contact.icon},width()-inset,margin()+inset);
   }
  }
 }

 if(p.summary){heading(summaryLabel(p.locale,design),height(p.summary,bodyStyle,2));put(p.summary,bodyStyle);}
 for(const section of p.sections){
  const {beforeSection,beforeEntries}=sectionBreaks(p,section);
  const first=section.blocks[0];
  if(beforeSection||beforeEntries.has(first.id))nextPage(!europe&&pages.length===1);
  const spaceBetween=europe&&(section.kind==='language'||section.kind==='technicalSkill')?7:entryGap;
  const sectionHeight=section.blocks.reduce((sum,block)=>sum+height(block.title,titleStyle)+detailsHeight(block)+
   block.lines.reduce((h,line)=>h+height(line.text,lineStyle(line)),0)+spaceBetween,0)-spaceBetween;
  heading(section.title,!beforeEntries.size&&sectionHeight<=124?sectionHeight:keepEntry(first));
  for(const [index,block] of section.blocks.entries()){
   if(index&&beforeEntries.has(block.id))nextPage();
   ensure(keepEntry(block));
   if(europe){
    const dates=block.period&&sideLines(block.period,dateStyle);
    if(dates&&dates.length===1&&block.title){
     const [line]=dates;
     draw(line,dateStyle,++group,railRight-line.width,y+titleStyle.size*1.04);
    }else if(dates)drawSide(dates,dateStyle);
    else put(block.period??'',dateStyle);
    put(block.title,titleStyle);
    put(block.details??'',detailStyle);
   }else{
    put(block.title,titleStyle);
    putDetails(block);
   }
   for(const line of block.lines)put(line.text,lineStyle(line));
   if(index<section.blocks.length-1)y+=spaceBetween;
  }
 }
 return {pages,warnings:[...warnings]};
}
