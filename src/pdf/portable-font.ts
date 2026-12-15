import type {FontFamily,Weight,TextLine} from './layout.ts';
export interface Glyph {id:number;advanceWidth:number;}
export interface FontSubset {includeGlyph(glyph:Glyph):number;encode():Uint8Array;}
export interface FontFace {postscriptName:string;unitsPerEm:number;ascent:number;descent:number;capHeight:number;italicAngle:number;bbox:{minX:number;minY:number;maxX:number;maxY:number};hasGlyphForCodePoint(cp:number):boolean;glyphForCodePoint(cp:number):Glyph;createSubset():FontSubset;}
export type FontSource={weight:Weight;family?:FontFamily;font:FontFace};
export type EncodedFont={index:number;family?:FontFamily;face:FontFace;subset:FontSubset;entries:Map<number,{cid:number;gid:number;width:number}>};
/** Basic, intentionally unshaped Latin/Greek/Cyrillic text. Unsupported complex scripts fail, rather than silently produce mangled names. */
export class PortableFonts{
 private fonts:EncodedFont[];private sources:FontSource[];private cache=new Map<string,{font:EncodedFont;glyph:Glyph}>();
 constructor(sources:FontSource[]){this.sources=sources;this.fonts=sources.map((s,index)=>({index,family:s.family,face:s.font,subset:s.font.createSubset(),entries:new Map()}));}
 private resolve(c:string,weight:Weight,family?:FontFamily){const key=`${family??'body'}:${weight}:${c}`,found=this.cache.get(key);if(found)return found;const cp=c.codePointAt(0)!;
  if(/[\p{Cc}\p{Cf}\p{M}]/u.test(c)||(!/[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}]/u.test(c)))throw new Error(`Carácter o escritura no compatible con el motor PDF: U+${cp.toString(16).toUpperCase()}`);
  const supports=(source:FontSource)=>source.weight===weight&&source.font.hasGlyphForCodePoint(cp);
  const preferred=this.sources.findIndex(s=>s.family===family&&supports(s));
  const idx=preferred>=0?preferred:this.sources.findIndex(s=>!s.family&&supports(s));
  if(idx<0)throw new Error(`No hay glifo para «${c}» (U+${cp.toString(16).toUpperCase()})`);const font=this.fonts[idx],glyph=font.face.glyphForCodePoint(cp);if(!glyph.id)throw new Error('Glifo no disponible');const result={font,glyph};this.cache.set(key,result);return result;}
 measure=(text:string,weight:Weight,size:number,family?:FontFamily)=>[...text].reduce((sum,c)=>{const {font,glyph}=this.resolve(c,weight,family);return sum+glyph.advanceWidth/font.face.unitsPerEm*size;},0);
 encode(line:TextLine){const runs:{font:EncodedFont;hex:string;width:number}[]=[];for(const c of line.text){const {font,glyph}=this.resolve(c,line.weight,line.family),cp=c.codePointAt(0)!;let e=font.entries.get(cp);if(!e){const cid=font.entries.size+1;if(cid>65535)throw new Error('Demasiados glifos');e={cid,gid:font.subset.includeGlyph(glyph),width:glyph.advanceWidth/font.face.unitsPerEm*1000};font.entries.set(cp,e);}let last=runs.at(-1);if(last?.font!==font){last={font,hex:'',width:0};runs.push(last);}last.hex+=e.cid.toString(16).padStart(4,'0');last.width+=e.width/1000*line.size;}return runs;}
 used(){return this.fonts.filter(f=>f.entries.size);}
}
