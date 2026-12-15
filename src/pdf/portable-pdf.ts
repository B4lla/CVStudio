import {europassContactPaths} from './europass-contact-paths.ts';
import {A4,layoutCv} from './layout.ts';
import type {CvLayout,TextLine} from './layout.ts';
import {PortableFonts} from './portable-font.ts';
import type {EncodedFont,FontSource} from './portable-font.ts';
import type {Projected} from '../core/projection.ts';
import {xmlEscape} from '../core/europass.ts';
import {imageDimensions,assertImageBounds} from '../core/image-header.ts';
export type PdfAttachment={name:string;data:Uint8Array;mime:string;description:string;relationship?:'Data'|'Unspecified'};
const contactPaths={
 email:'0 1 9 6 re 0 7 m 4.5 3.5 l 9 7 l S',
 phone:'1 7 m 2 8 l 4 6 l 3 5 l 6 2 l 7 3 l 9 1 l 8 0 l 6 0 l 1 5 l h S',
 location:'4.5 0 m 3.3 1.6 1 3.6 1 5.4 c 1 10 8 10 8 5.4 c 8 3.6 5.7 1.6 4.5 0 c h 4.5 5.5 m 4.6 5.5 l S',
};
const utf8=new TextEncoder();
const ascii=(s:string)=>{if(/[^\x00-\x7f]/.test(s))throw new Error('Non-ASCII PDF syntax');return utf8.encode(s);};
const num=(n:number)=>{if(!Number.isFinite(n))throw new Error('Invalid PDF coordinate');return String(Math.round(n*1000)/1000);};
const hex=(n:number)=>n.toString(16).padStart(4,'0').toUpperCase();
const utf16=(s:string)=>Array.from({length:s.length},(_,i)=>hex(s.charCodeAt(i))).join('');
const text=(s:string)=>`<FEFF${utf16(s)}>`;
const literal=(s:string)=>`(${s.replace(/[\\()]/g,'\\$&')})`;
const name=(s:string)=>'/'+Array.from(utf8.encode(s),b=>b>=33&&b<=126&&!['#','(',')','<','>','[',']','{','}','/','%'].includes(String.fromCharCode(b))?String.fromCharCode(b):'#'+b.toString(16).padStart(2,'0').toUpperCase()).join('');
const ref=(n:number)=>`${n} 0 R`;
const refs=(ids:number[])=>`[${ids.map(ref).join(' ')}]`;
const join=(parts:Uint8Array[])=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let o=0;for(const p of parts){out.set(p,o);o+=p.length;}return out;};
class PdfWriter{
 private objects:(Uint8Array|undefined)[]=[];
 reserve(){this.objects.push(undefined);return this.objects.length;}
 set(id:number,s:string|Uint8Array){if(id<1||id>this.objects.length||this.objects[id-1])throw new Error('Invalid PDF object assignment');this.objects[id-1]=typeof s==='string'?ascii(s):s;}
 add(s:string|Uint8Array){const id=this.reserve();this.set(id,s);return id;}
 stream(data:Uint8Array,dict=''){return this.add(join([ascii(`<< /Length ${data.length} ${dict} >>\nstream\n`),data,ascii('\nendstream')]));}
 save(root:number,info:number){const parts=[ascii('%PDF-1.7\n'),new Uint8Array([37,226,227,207,211,10])],offsets=[0];let cursor=parts.reduce((n,p)=>n+p.length,0);for(const [i,obj] of this.objects.entries()){if(!obj)throw new Error('Unassigned PDF object');offsets.push(cursor);const part=join([ascii(`${i+1} 0 obj\n`),obj,ascii('\nendobj\n')]);parts.push(part);cursor+=part.length;}
  if(cursor>25*1024*1024)throw new Error('PDF exceeds 25 MiB');parts.push(ascii(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(o=>`${String(o).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length} /Root ${ref(root)} /Info ${ref(info)} >>\nstartxref\n${cursor}\n%%EOF\n`));return join(parts);}
}
const rgb=(s:string)=>[1,3,5].map(i=>num(parseInt(s.slice(i,i+2),16)/255)).join(' ');
// Bézier-rounded clipping path, in PDF coordinates; no rasterized decorative frame.
function roundedRect(x:number,y:number,w:number,h:number,r:number){
 r=Math.min(Math.max(0,r),w/2,h/2);if(!r)return `${num(x)} ${num(y)} ${num(w)} ${num(h)} re`;
 const k=.552284749831*r, X=x+w,Y=y+h,pt=(a:number,b:number)=>`${num(a)} ${num(b)}`;
 return `${pt(x+r,y)} m ${pt(X-r,y)} l ${pt(X-r+k,y)} ${pt(X,y+r-k)} ${pt(X,y+r)} c ${pt(X,Y-r)} l ${pt(X,Y-r+k)} ${pt(X-r+k,Y)} ${pt(X-r,Y)} c ${pt(x+r,Y)} l ${pt(x+r-k,Y)} ${pt(x,Y-r+k)} ${pt(x,Y-r)} c ${pt(x,y+r)} l ${pt(x,y+r-k)} ${pt(x+r-k,y)} ${pt(x+r,y)} c h`;
}
function embedFont(w:PdfWriter,font:EncodedFont){const {face,entries}=font;const scale=1000/face.unitsPerEm;const prefix=String.fromCharCode(65+font.index%26)+ 'CVSTU';const base=name(`${prefix}+${face.postscriptName}`);const fontBytes=font.subset.encode();if(fontBytes.length<100)throw new Error('Invalid font subset');const ff=w.stream(fontBytes,`/Length1 ${fontBytes.length}`);
 const bbox=[face.bbox.minX,face.bbox.minY,face.bbox.maxX,face.bbox.maxY].map(n=>num(n*scale)).join(' ');
 const fd=w.add(`<< /Type /FontDescriptor /FontName ${base} /Flags ${font.family==='display'?34:32} /FontBBox [${bbox}] /ItalicAngle ${num(face.italicAngle??0)} /Ascent ${num(face.ascent*scale)} /Descent ${num(face.descent*scale)} /CapHeight ${num((face.capHeight??face.ascent)*scale)} /StemV 80 /FontFile2 ${ref(ff)} >>`);
 const gids=new Uint8Array((entries.size+1)*2),view=new DataView(gids.buffer);const widths:number[]=[];const pairs:string[]=[];for(const [cp,e] of entries){view.setUint16(e.cid*2,e.gid);widths.push(e.width);pairs.push(`<${hex(e.cid)}> <${utf16(String.fromCodePoint(cp))}>`);}
 const cidmap=w.stream(gids);const cidfont=w.add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont ${base} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${ref(fd)} /CIDToGIDMap ${ref(cidmap)} /DW 1000 /W [1 [${widths.map(num).join(' ')}]] >>`);
 const blocks:string[]=[];for(let i=0;i<pairs.length;i+=100){const part=pairs.slice(i,i+100);blocks.push(`${part.length} beginbfchar\n${part.join('\n')}\nendbfchar`);}
 const cmap=w.stream(ascii(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /CVStudioUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${blocks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n`));
 return w.add(`<< /Type /Font /Subtype /Type0 /BaseFont ${base} /Encoding /Identity-H /DescendantFonts [${ref(cidfont)}] /ToUnicode ${ref(cmap)} >>`);
}
function xmp(p:Projected,now:Date,title:string,subject:string){const e=xmlEscape,stamp=now.toISOString();return utf8.encode(`<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${e(title)}</rdf:li></rdf:Alt></dc:title><dc:language><rdf:Bag><rdf:li>${e(p.locale)}</rdf:li></rdf:Bag></dc:language><dc:format>application/pdf</dc:format><dc:description><rdf:Alt><rdf:li xml:lang="x-default">${e(subject)}</rdf:li></rdf:Alt></dc:description><xmp:CreatorTool>CV Studio</xmp:CreatorTool><pdf:Producer>CV Studio</pdf:Producer><xmp:CreateDate>${stamp}</xmp:CreateDate><xmp:ModifyDate>${stamp}</xmp:ModifyDate></rdf:Description></rdf:RDF></x:xmpmeta>\n<?xpacket end="w"?>`);}
function jpegInfo(bytes:Uint8Array){const dims=imageDimensions(bytes);assertImageBounds(dims,1600,1600*1600);if(dims.mime!=='image/jpeg')throw new Error('Se requiere una foto JPEG normalizada');let i=2;while(i+3<bytes.length&&bytes[i++]===255){while(bytes[i]===255)i++;const m=bytes[i++];if(m===0xda||m===0xd9)break;if(m===1||m>=0xd0&&m<=0xd7)continue;const length=bytes[i]*256+bytes[i+1];if(length<2||i+length>bytes.length)break;if([0xc0,0xc1,0xc2].includes(m)){const components=bytes[i+7];if(bytes[i+2]!==8||![1,3].includes(components))throw new Error('JPEG no compatible');return {...dims,components};}i+=length;}throw new Error('JPEG sin cabecera compatible');}
export function generatePortablePdf(p:Projected,sources:FontSource[],options:{attachments?:PdfAttachment[];photoJpeg?:Uint8Array;brandJpeg?:Uint8Array;now?:Date;design?:'europass'}={}):{bytes:Uint8Array;layout:CvLayout}{
 const fonts=new PortableFonts(sources),layout=layoutCv(p,fonts.measure,options.design),w=new PdfWriter(),root=w.reserve(),pageTree=w.reserve(),tagged=p.variant==='ats',structRoot=tagged?w.reserve():0,document=tagged?w.reserve():0;const now=options.now??new Date(),date=`D:${now.toISOString().replace(/[-:T]/g,'').slice(0,14)}Z`;
 const attachments=options.attachments??[];if(tagged&&(attachments.length||options.photoJpeg||p.photo))throw new Error('ATS must be clean');if(!!p.photo!==!!options.photoJpeg)throw new Error('Photo and projection mismatch');
 const jpeg=(bytes:Uint8Array)=>{
  const photo=jpegInfo(bytes);
  const object=w.stream(bytes,`/Type /XObject /Subtype /Image /Width ${photo.width} /Height ${photo.height} /ColorSpace ${photo.components===3?'/DeviceRGB':'/DeviceGray'} /BitsPerComponent 8 /Filter /DCTDecode`);
  return {photo,object};
 };
 const portrait=options.photoJpeg?jpeg(options.photoJpeg):undefined;
 const photo=portrait?.photo,image=portrait?.object;
 if(!!options.brandJpeg!==(options.design==='europass')||tagged&&options.brandJpeg)throw new Error('Unexpected Europass brandmark');
 const brand=options.brandJpeg?jpeg(options.brandJpeg).object:0;
 const pageIds=layout.pages.map(()=>w.reserve()),groupRefs=new Map<number,{id:number;role:TextLine['role'];kids:string[]}>(),parentEntries:string[]=[];const pageRecords:{contents:number;annots:number[];fontIndices:Set<number>;photo:boolean}[]=[];
 for(const [index,page] of layout.pages.entries()){const ops:string[]=[],annots:number[]=[],fontIndices=new Set<number>(),parents:number[]=[];let hasPhoto=false;for(const item of page.items){
  if(item.type==='rect'){ops.push(`/Artifact BMC q ${rgb(item.color)} rg ${num(item.x)} ${num(A4.height-item.y-item.height)} ${num(item.width)} ${num(item.height)} re f Q EMC`);continue;}
  if(item.type==='rule'){ops.push(`/Artifact BMC q ${rgb(item.color)} RG ${num(item.thickness??.6)} w ${num(item.x)} ${num(A4.height-item.y)} m ${num(item.x+item.width)} ${num(A4.height-item.y)} l S Q EMC`);continue;}
  if(item.type==='contactIcon'){
   if(options.design==='europass'){
    ops.push(`/Artifact BMC q ${rgb(item.color)} rg 1 0 0 1 ${num(item.x)} ${num(A4.height-item.y)} cm ${europassContactPaths[item.icon]} Q EMC`);
    continue;
   }
   ops.push(`/Artifact BMC q ${rgb(item.color)} RG .8 w 1 J 1 j 1 0 0 1 ${num(item.x)} ${num(A4.height-item.y-8)} cm ${contactPaths[item.icon]} Q EMC`);continue;}
  if(item.type==='brandmark'){
   ops.push(`/Artifact BMC q ${num(item.width)} 0 0 ${num(item.height)} ${num(item.x)} ${num(A4.height-item.y-item.height)} cm /Brandmark Do Q EMC`);
   continue;
  }
  if(item.type==='photo'){if(!photo||!image)throw new Error('Missing photo');const scale=Math.max(item.width/photo.width,item.height/photo.height),iw=photo.width*scale,ih=photo.height*scale,ix=item.x+(item.width-iw)/2,iy=A4.height-item.y-item.height+(item.height-ih)/2;const outline=roundedRect(item.x,A4.height-item.y-item.height,item.width,item.height,item.radius??0);ops.push(`q ${outline} W n ${num(iw)} 0 0 ${num(ih)} ${num(ix)} ${num(iy)} cm /Photo Do Q`);if(item.borderColor)ops.push(`/Artifact BMC q ${rgb(item.borderColor)} RG ${num(item.borderWidth??.8)} w ${outline} S Q EMC`);hasPhoto=true;continue;}
  let marked=false;if(tagged){if(item.role==='Artifact'){ops.push('/Artifact BMC');marked=true;}else{let group=groupRefs.get(item.group);if(!group){group={id:w.reserve(),role:item.role,kids:[]};groupRefs.set(item.group,group);}const mcid=parents.length;parents.push(group.id);group.kids.push(`<< /Type /MCR /Pg ${ref(pageIds[index])} /MCID ${mcid} >>`);ops.push(`/${item.role} << /MCID ${mcid} >> BDC`);marked=true;}}
  let x=item.x;for(const run of fonts.encode(item)){fontIndices.add(run.font.index);ops.push(`BT /F${run.font.index} ${num(item.size)} Tf ${rgb(item.color)} rg 1 0 0 1 ${num(x)} ${num(A4.height-item.y)} Tm <${run.hex}> Tj ET`);x+=run.width;}
  if(marked)ops.push('EMC');if(item.url&&!tagged){const uri=new URL(item.url);const web=['http:','https:'].includes(uri.protocol)&&!uri.username&&!uri.password;
   const email=options.design==='europass'&&/^mailto:[^\s@?&#%]+@[^\s@?&#%]+\.[^\s@?&#%]+$/u.test(item.url);
   if(!web&&!email)throw new Error('Invalid link');
   if(options.design==='europass')ops.push(`/Artifact BMC q ${rgb(item.color)} RG .5 w ${num(item.x)} ${num(A4.height-item.y-2)} m ${num(item.x+item.width)} ${num(A4.height-item.y-2)} l S Q EMC`);
   const u=uri.href;annots.push(w.add(`<< /Type /Annot /Subtype /Link /Rect [${num(item.x)} ${num(A4.height-item.y-item.size*.3)} ${num(item.x+item.width)} ${num(A4.height-item.y+item.size)}] /Border [0 0 0] /A << /S /URI /URI ${literal(u.replace(/[^\x21-\x7e]/g,c=>encodeURIComponent(c)))} >> >>`));}
 }
 if(tagged)parentEntries.push(`${index} ${refs(parents)}`);pageRecords.push({contents:w.stream(ascii(ops.join('\n'))),annots,fontIndices,photo:hasPhoto});}
 const fontRefs=new Map(fonts.used().map(f=>[f.index,embedFont(w,f)]));
 for(const [i,r] of pageRecords.entries()){const fontDict=[...r.fontIndices].map(n=>`/F${n} ${ref(fontRefs.get(n)!)}`).join(' ');w.set(pageIds[i],`<< /Type /Page /Parent ${ref(pageTree)} /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /Font << ${fontDict} >>${r.photo||i===0&&brand?` /XObject << ${r.photo&&image?`/Photo ${ref(image)}`:''} ${i===0&&brand?`/Brandmark ${ref(brand)}`:''} >>`:''} >> /Contents ${ref(r.contents)}${r.annots.length?` /Annots ${refs(r.annots)}`:''}${tagged?` /StructParents ${i} /Tabs /S`:''} >>`);}
 w.set(pageTree,`<< /Type /Pages /Count ${pageIds.length} /Kids ${refs(pageIds)} >>`);
 if(tagged){for(const g of groupRefs.values())w.set(g.id,`<< /Type /StructElem /S /${g.role} /P ${ref(document)} /K [${g.kids.join(' ')}] >>`);w.set(document,`<< /Type /StructElem /S /Document /P ${ref(structRoot)} /K ${refs([...groupRefs.values()].map(g=>g.id))} >>`);const parentTree=w.add(`<< /Nums [${parentEntries.join(' ')}] >>`);w.set(structRoot,`<< /Type /StructTreeRoot /K ${ref(document)} /ParentTree ${ref(parentTree)} /ParentTreeNextKey ${pageIds.length} >>`);}
 let files='';const sorted=[...attachments].sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);if(new Set(sorted.map(a=>a.name)).size!==sorted.length)throw new Error('Duplicate attachment');if(sorted.length){const specs=sorted.map(a=>{if(!/^[a-zA-Z0-9._-]{1,80}$/.test(a.name)||a.data.length>10*1024*1024)throw new Error('Invalid attachment');const stream=w.stream(a.data,`/Type /EmbeddedFile /Subtype ${name(a.mime)} /Params << /Size ${a.data.length}${options.design?` /CreationDate ${literal(date)}`: ''} /ModDate ${literal(date)} >>`);return w.add(`<< /Type /Filespec /F ${literal(a.name)} /UF ${text(a.name)} /Desc ${text(a.description)} /EF << /F ${ref(stream)} /UF ${ref(stream)} >>${options.design?'':` /AFRelationship /${a.relationship??'Data'}`} >>`);});const tree=w.add(`<< /Names [${sorted.map((a,i)=>`${literal(a.name)} ${ref(specs[i])}`).join(' ')}] >>`);files=` /Names << /EmbeddedFiles ${ref(tree)} >> /AF ${refs(specs)}`;}
 const subject=options.design?'Europass CV':p.locale==='es-ES'?'Currículum vitae':'Curriculum vitae';const title=options.design?`Europass CV – ${p.name}`:p.name;const metadata=w.stream(xmp(p,now,title,subject),'/Type /Metadata /Subtype /XML');const info=w.add(`<< /Title ${text(title)} /Subject ${text(subject)} /Creator (CV Studio) /Producer (CV Studio) /CreationDate ${literal(date)} /ModDate ${literal(date)} >>`);
 w.set(root,`<< /Type /Catalog /Pages ${ref(pageTree)} /Lang ${literal(p.locale)} /Metadata ${ref(metadata)} /ViewerPreferences << /DisplayDocTitle true >>${options.design?` /PageLayout /OneColumn`:''}${tagged?` /MarkInfo << /Marked true >> /StructTreeRoot ${ref(structRoot)}`:''}${files} >>`);
 return {bytes:w.save(root,info),layout};
}
