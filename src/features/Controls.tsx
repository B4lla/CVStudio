import {useId,useLayoutEffect,useRef} from 'react';
import type {ButtonHTMLAttributes,ReactNode} from 'react';

const paths={
 plus:'M12 5v14M5 12h14',
 minus:'M5 12h14',
 up:'m6 15 6-6 6 6',
 down:'m6 9 6 6 6-6',
 left:'m15 6-6 6 6 6',
 right:'m9 6 6 6-6 6',
 close:'m6 6 12 12M18 6 6 18',
 settings:'M4 7h6m4 0h6M4 17h10m4 0h2M10 4v6m4 4v6',
 photo:'M4 8h4l2-3h4l2 3h4v11H4zM15 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 copy:'M9 9h11v11H9zM5 15H4V4h11v1',
 trash:'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5',
 grip:'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
 undo:'m8 6-4 4 4 4m-4-4h10a5 5 0 0 1 0 10',
 redo:'m16 6 4 4-4 4m4-4H10a5 5 0 0 0 0 10',
 fit:'M8 4H4v16h4m8-16h4v16h-4M7 12h10m-7-3-3 3 3 3m4-6 3 3-3 3',
 text:'M4 6h16M4 10h16M4 14h16M4 18h10',
 bell:'M18 9a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7m-8 10a2 2 0 0 0 4 0',
 rotate:'M4 12a8 8 0 1 1 2.3 5.7M4 5v7h7',
 import:'M12 3v12m-4-4 4 4 4-4M5 15v5h14v-5',
 search:'M15.5 15.5 20 20M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
 star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z',
 archive:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
 branch:'M6 4v12m0-4h5a5 5 0 0 0 5-5V4M3 7l3-3 3 3m4 0 3-3 3 3M6 16v4',
 restore:'M4 10a8 8 0 1 1 2 8M4 5v5h5m3-2v5l3 2',
 spark:'m12 3 2.8 6.2L21 12l-6.2 2.8L12 21l-2.8-6.2L3 12l6.2-2.8z',
};
export type IconName=keyof typeof paths;

export function Icon({name}:{name:IconName}){
 return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
  strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
  <path d={paths[name]}/>
 </svg>;
}

export function IconButton({icon,label,className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{icon:IconName;label:string}){
 return <button type="button" className={`iconButton ${className}`} aria-label={label} title={label} {...props}><Icon name={icon}/></button>;
}

export function ControlDialog({title,close,closeLabel,children}:{title:string;close:()=>void;closeLabel:string;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 const titleId=useId();
 useLayoutEffect(()=>{
  const dialog=ref.current;
  if(!dialog)return;
  const previous=document.activeElement;
  dialog.showModal();
  return ()=>{
   dialog.close();
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
  };
 },[]);
 return <dialog ref={ref} className="controlDialog" aria-labelledby={titleId}
  onCancel={event=>{event.preventDefault();close();}}
  onClick={event=>{if(event.target===event.currentTarget)close();}}>
  <div className="controlDialogPanel">
   <header><h2 id={titleId}>{title}</h2><IconButton icon="close" label={closeLabel} onClick={close}/></header>
   <div className="controlDialogBody">{children}</div>
  </div>
 </dialog>;
}
