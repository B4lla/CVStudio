import type {Projected} from './projection.ts';
/** Fixed typography tokens, in PDF points. No user-defined geometry. */
export function layoutTokens(p:Pick<Projected,'variant'|'density'>){
 const visual=p.variant==='visual',compact=visual&&p.density==='compact';
 return {margin:visual?49:40,top:visual?42:38,bottom:visual?48:40,body:10.5,leading:compact?1.32:1.42,name:visual?25:26,section:visual?13:12,entryGap:compact?5:9,sectionGap:compact?8:11,photoWidth:88,photoHeight:108,headingKeep:42,entryKeep:24,accent:visual?'#1f527d':'#111111',muted:visual?'#40566b':'#111111'};
}
/** Avoid materialising multiple obsolete PDF jobs during rapid editing. */
export class SerialRenderQueue {
 private tail:Promise<void>=Promise.resolve();
 run<T>(job:()=>Promise<T>,stale:()=>boolean):Promise<T|undefined>{
  const next=this.tail.then(()=>stale()?undefined:job());
  this.tail=next.then(()=>{},()=>{});return next;
 }
}
