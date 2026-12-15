import {create} from 'fontkit';
import type {FontSource,FontFace} from './portable-font';
import latinRegular from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url';
import latinBold from '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff?url';
import extRegular from '@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff?url';
import extBold from '@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff?url';
import greekRegular from '@fontsource/noto-sans/files/noto-sans-greek-400-normal.woff?url';
import greekBold from '@fontsource/noto-sans/files/noto-sans-greek-700-normal.woff?url';
import cyrillicRegular from '@fontsource/noto-sans/files/noto-sans-cyrillic-400-normal.woff?url';
import cyrillicBold from '@fontsource/noto-sans/files/noto-sans-cyrillic-700-normal.woff?url';
import openLatin from '@fontsource/open-sans/files/open-sans-latin-400-normal.woff?url';
import openLatinBold from '@fontsource/open-sans/files/open-sans-latin-700-normal.woff?url';
import openExt from '@fontsource/open-sans/files/open-sans-latin-ext-400-normal.woff?url';
import openExtBold from '@fontsource/open-sans/files/open-sans-latin-ext-700-normal.woff?url';
import openGreek from '@fontsource/open-sans/files/open-sans-greek-400-normal.woff?url';
import openGreekBold from '@fontsource/open-sans/files/open-sans-greek-700-normal.woff?url';
import openCyrillic from '@fontsource/open-sans/files/open-sans-cyrillic-400-normal.woff?url';
import openCyrillicBold from '@fontsource/open-sans/files/open-sans-cyrillic-700-normal.woff?url';
import serifLatin from '@fontsource/source-serif-4/files/source-serif-4-latin-600-normal.woff?url';
import serifExt from '@fontsource/source-serif-4/files/source-serif-4-latin-ext-600-normal.woff?url';
import serifGreek from '@fontsource/source-serif-4/files/source-serif-4-greek-600-normal.woff?url';
import serifCyrillic from '@fontsource/source-serif-4/files/source-serif-4-cyrillic-600-normal.woff?url';
const noto=[latinRegular,latinBold,extRegular,extBold,greekRegular,greekBold,cyrillicRegular,cyrillicBold];
const families={
 noto,
 editorial:[...noto,serifLatin,serifExt,serifGreek,serifCyrillic],
 europass:[openLatin,openLatinBold,openExt,openExtBold,openGreek,openGreekBold,openCyrillic,openCyrillicBold],
};
const cache=new Map<keyof typeof families,Promise<FontSource[]>>();
/** All assets are bundled locally by Vite. Never fetch fonts from the Internet. */
export function browserFonts(family:keyof typeof families='noto'){
 const loaded=cache.get(family);
 if(loaded)return loaded;
 const pending=Promise.all(families[family].map(async(url,index)=>{
  const response=await fetch(url);
  if(!response.ok)throw new Error('No se pudo cargar una fuente local');
  const font=create(new Uint8Array(await response.arrayBuffer())) as FontFace;
  if(family==='editorial'&&index>=noto.length)return {weight:'bold',family:'display',font} satisfies FontSource;
  return {weight:index%2===0?'regular':'bold',font} satisfies FontSource;
 })).catch(error=>{cache.delete(family);throw error;});
 cache.set(family,pending);
 return pending;
}
