export type ImageDimensions={width:number;height:number;mime:'image/jpeg'|'image/png'|'image/webp'};
const ascii=(b:Uint8Array,offset:number,s:string)=>offset+s.length<=b.length&&Array.from(s).every((c,i)=>b[offset+i]===c.charCodeAt(0));
/** Reads only bounded image headers. It is not a full decoder or integrity check. */
export function imageDimensions(b:Uint8Array):ImageDimensions {
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength);const u16=(o:number)=>view.getUint16(o);const u24le=(o:number)=>b[o]+(b[o+1]<<8)+(b[o+2]<<16);
 if(b.length>=24&&b[0]===137&&ascii(b,1,'PNG')&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10&&view.getUint32(8)===13&&ascii(b,12,'IHDR'))return {mime:'image/png',width:view.getUint32(16),height:view.getUint32(20)};
 if(b.length>=30&&ascii(b,0,'RIFF')&&ascii(b,8,'WEBP')){
  if(ascii(b,12,'VP8X')&&view.getUint32(16,true)>=10)return {mime:'image/webp',width:u24le(24)+1,height:u24le(27)+1};
  if(ascii(b,12,'VP8L')&&view.getUint32(16,true)>=5&&b[20]===0x2f){const bits=view.getUint32(21,true);return {mime:'image/webp',width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1};}
  if(ascii(b,12,'VP8 ')&&view.getUint32(16,true)>=10&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a)return {mime:'image/webp',width:view.getUint16(26,true)&0x3fff,height:view.getUint16(28,true)&0x3fff};
 }
 if(b.length>=4&&b[0]===0xff&&b[1]===0xd8){let i=2;const sof=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);while(i+3<b.length){if(b[i++]!==0xff)break;while(i<b.length&&b[i]===0xff)i++;const marker=b[i++];if(marker===0xd9||marker===0xda)break;if(marker===1||marker>=0xd0&&marker<=0xd7)continue;if(i+2>b.length)break;const len=u16(i);if(len<2||i+len>b.length)break;if(sof.has(marker)&&len>=8)return {mime:'image/jpeg',width:u16(i+5),height:u16(i+3)};i+=len;}}
 throw new Error('No se reconoce una cabecera JPG, PNG o WebP válida dentro del límite permitido.');
}
export function assertImageBounds(d:ImageDimensions,maxSide=10000,maxPixels=25_000_000){if(!Number.isInteger(d.width)||!Number.isInteger(d.height)||d.width<1||d.height<1||d.width>maxSide||d.height>maxSide||d.width*d.height>maxPixels)throw new Error('Dimensiones de imagen fuera del límite permitido');}
