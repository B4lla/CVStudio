import {useState} from 'react';
import {ControlDialog,Icon} from './Controls';
import {useUi} from './i18n';

type Notice={label:string;text:string;level:'error'|'warning'|'info';dismiss?:()=>void};

export function Notices({items}:{items:Notice[]}){
 const {t}=useUi();
 const [open,setOpen]=useState(false);
 const visible=items.filter(item=>item.text);
 const errors=visible.filter(item=>item.level==='error');
 return <>
  <span className="srOnly" role="alert">{errors.map(item=>`${item.label}. ${item.text}`).join(' ')}</span>
  <span className="srOnly" role="status">{visible.filter(item=>item.level==='info').map(item=>item.text).join(' ')}</span>
  <button className={`noticeButton ${errors.length?'hasErrors':''}`} aria-label={`${t('Avisos')} (${visible.length})`}
   title={t('Avisos')} aria-haspopup="dialog" onClick={()=>setOpen(true)}><Icon name="bell"/><span>{visible.length}</span></button>
  {open&&<ControlDialog title={t('Avisos')} close={()=>setOpen(false)} closeLabel={t('Cerrar')}>
   {visible.length?<ul className="noticeList">{visible.map(item=><li key={`${item.label}-${item.text}`} data-level={item.level}>
    <div><strong>{item.label}</strong><p>{item.text}</p></div>
    {item.dismiss&&<button onClick={item.dismiss}>{t('Descartar')}</button>}
   </li>)}</ul>:<p>{t('No hay avisos.')}</p>}
  </ControlDialog>}
 </>;
}
