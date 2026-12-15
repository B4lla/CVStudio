import {useEffect,useRef,useState} from 'react';
import type {PDFDocumentProxy,RenderTask} from 'pdfjs-dist';
import {loadPdf} from '../pdf/renderer';
import type {Rendered} from '../pdf/renderer';
import {useUi} from './i18n';
import {IconButton} from './Controls';

const zoomLevels=[0.6,0.75,0.9,1,1.25,1.5];

type Props={
 result?:Rendered;
 updating:boolean;
 failed:boolean;
 errorDetail?:string;
 needsName:boolean;
 onError:(message:string)=>void;
};

export function Preview({result,updating,failed,errorDetail,needsName,onError}:Props){
 const {t}=useUi();
 const surface=useRef<HTMLDivElement>(null);
 const [loaded,setLoaded]=useState<{result:Rendered;doc:PDFDocumentProxy}>();
 const [page,setPage]=useState(1);
 const [zoom,setZoom]=useState(0);
 const [showText,setShowText]=useState(false);
 const [painted,setPainted]=useState<{result:Rendered;page:number;zoom:number}>();
 const pages=result?.pages??0;
 const pageNumber=Math.min(page,pages||1);
 const painting=!!result&&!showText&&(!painted||painted.result!==result||painted.page!==pageNumber||painted.zoom!==zoom);

 useEffect(()=>{
  if(pages)setPage(previous=>Math.min(previous,pages));
 },[pages]);

 useEffect(()=>{
  if(!result){setLoaded(undefined);setPainted(undefined);surface.current?.replaceChildren();return;}
  const task=loadPdf(result.bytes);
  let active=true;
  void task.promise.then(doc=>{
   if(active)setLoaded({result,doc});
  }).catch(error=>{if(active)onError(String(error));});
  return ()=>{active=false;void task.destroy().catch(()=>{});};
 },[result,onError]);

 useEffect(()=>{
  if(!loaded||loaded.result!==result||showText)return;
  let active=true;
  let render:RenderTask|undefined;
  async function paint(doc:PDFDocumentProxy,frame:Rendered){
   const pdfPage=await doc.getPage(pageNumber);
   if(!active)return;
   const viewport=pdfPage.getViewport({scale:zoom||1});
   const pixelRatio=Math.min(window.devicePixelRatio||1,2);
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width*pixelRatio);
   canvas.height=Math.ceil(viewport.height*pixelRatio);
   canvas.style.width=`${viewport.width}px`;
   canvas.classList.toggle('fitPaper',zoom===0);
   const context=canvas.getContext('2d');
   if(!context)throw new Error('Canvas no disponible');
   render=pdfPage.render({canvasContext:context,viewport,transform:[pixelRatio,0,0,pixelRatio,0,0]});
   await render.promise;
   if(!active)return;
   // Swap the completed page in one operation so the old frame stays visible.
   surface.current?.replaceChildren(canvas);
   setPainted({result:frame,page:pageNumber,zoom});
   onError('');
  }
  void paint(loaded.doc,loaded.result).catch(error=>{if(active)onError(String(error));});
  return ()=>{active=false;render?.cancel();};
 },[loaded,result,pageNumber,zoom,showText,onError]);

 const pending=!failed&&(updating||painting);
 const status=needsName&&result?t('Falta el nombre del CV'):failed?t('Vista previa sin actualizar'):pending?t('Actualizando vista previa…'):result?t('Actualizado'):'';
 const placeholder=pending?t('Generando…'):failed?t('Consulta los avisos para ver el error.'):t('Introduce el nombre y los datos del CV para generar la vista previa.');
 const zoomIndex=zoomLevels.indexOf(zoom||1);
 const zoomLabel=zoom?`${Math.round(zoom*100)}%`:t('Ajustado');

 return <>
  <div className="previewControls">
   <div className="pageControls">
    <IconButton icon="left" label={t('Anterior')} disabled={pageNumber<=1} onClick={()=>setPage(pageNumber-1)}/>
    <span>{pages?pageNumber:'—'} / {pages||'—'}</span>
    <IconButton icon="right" label={t('Siguiente')} disabled={pageNumber>=pages} onClick={()=>setPage(pageNumber+1)}/>
   </div>
   <div className="zoomControls" role="group" aria-label="Zoom">
    <IconButton icon="minus" label={t('Alejar')} disabled={showText||!result||zoomIndex===0} onClick={()=>setZoom(zoomLevels[zoomIndex-1])}/>
    <output>{zoomLabel}</output>
    <IconButton icon="plus" label={t('Acercar')} disabled={showText||!result||zoomIndex===zoomLevels.length-1} onClick={()=>setZoom(zoomLevels[zoomIndex+1])}/>
    <IconButton icon="fit" label={t('Ajustar ancho')} disabled={showText||!result} aria-pressed={zoom===0} onClick={()=>setZoom(0)}/>
   </div>
   <IconButton icon="text" label={t('Ver texto')} disabled={!result} aria-pressed={showText} onClick={()=>setShowText(previous=>!previous)}/>
  </div>
  <p className="previewStatus" role="status">{status}</p>
  {failed&&errorDetail&&<p className="dialogHint" role="alert">{t(errorDetail)}</p>}
  <div className="previewViewport" tabIndex={0} aria-label={t('Vista previa')}>
   {showText&&result&&<pre className="extracted">{result.text}</pre>}
   <div className="paper" hidden={showText} role="img" aria-label={`${t('Vista previa')} · ${painted?.page??pageNumber}`} ref={surface}/>
   {!painted&&!showText&&<div className="paperPlaceholder">{placeholder}</div>}
  </div>
 </>;
}
