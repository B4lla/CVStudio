import {useEffect,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {formatAiContext,professionalContext} from '../core/ai-context';
import type {CvDocument} from '../core/model';
import {native} from '../storage/repository';
import {useUi} from './i18n';
import {Icon} from './Controls';

type Connection={command:string;args:string[]};

export function AiPanel({cv,dirty}:{cv:CvDocument;dirty:boolean}){
 const {t}=useUi();
 const [selection,setSelection]=useState(0);
 const [connection,setConnection]=useState<Connection>();
 const [editConnection,setEditConnection]=useState<{cvId:string;connection:Connection}>();
 const [mode,setMode]=useState<'share'|'edit'>('share');
 const [checking,setChecking]=useState(false);
 const [client,setClient]=useState<'codex'|'json'>('codex');
 const [notice,setNotice]=useState('');
 const [error,setError]=useState('');
 const [saving,setSaving]=useState(false);
 const {context,clipped}=professionalContext(cv);
 const sections=selection<0?context.sections:context.sections.slice(selection,selection+1);
 const selected={...context,sections};
 const {full,copy}=formatAiContext(selected);
 const active=mode==='edit'?(editConnection?.cvId===cv.id&&!checking?editConnection.connection:undefined):connection;
 const server=mode==='edit'?'cvstudio_edit':'cvstudio';
 const config=active?(client==='codex'?
  `[mcp_servers.${server}]\ncommand = ${JSON.stringify(active.command)}\nargs = ${JSON.stringify(active.args)}`:
  JSON.stringify({mcpServers:{[server]:active}},null,2)):'';

 useEffect(()=>{
  if(mode!=='edit'||!native())return;
  let cancelled=false;
  setChecking(true);
  setEditConnection(undefined);
  void invoke<Connection|null>('edit_connection',{id:cv.id}).then(result=>{
   if(!cancelled)setEditConnection(result?{cvId:cv.id,connection:result}:undefined);
  }).catch(()=>{if(!cancelled)setError(t('No se pudo consultar la conexión de edición.'));})
   .finally(()=>{if(!cancelled)setChecking(false);});
  return ()=>{cancelled=true;};
 },[cv.id,mode]);

 async function copyText(text:string){
  setError('');setNotice('');
  try{await navigator.clipboard.writeText(text);setNotice(t('Copiado.'));}
  catch{setError(t('No se pudo copiar. Selecciona el texto y cópialo manualmente.'));}
 }

 async function saveContext(){
  setError('');setNotice('');setSaving(true);
  try{
   const bytes=new TextEncoder().encode(JSON.stringify(selected));
   const result=await invoke<Connection|null>('write_ai_context',{bytes:Array.from(bytes)});
   if(result){setConnection(result);setNotice(t('Contexto guardado.'));}
  }catch{setError(t('No se pudo guardar el contexto. Comprueba la carpeta y elige un nombre libre.'));}
  finally{setSaving(false);}
 }

 async function changeEdit(enable:boolean){
  setError('');setNotice('');setSaving(true);
  try{
   if(enable){
    const result=await invoke<Connection>('start_edit',{id:cv.id,revision:cv.revision});
    setEditConnection({cvId:cv.id,connection:result});
    setNotice(t('Conexión de edición activada.'));
   }else{
    await invoke('stop_edit',{id:cv.id});
    setEditConnection(undefined);
    setNotice(t('Conexión de edición revocada.'));
   }
  }catch{setError(t('No se pudo cambiar la conexión. Comprueba que el CV esté guardado y sin conflictos.'));}
  finally{setSaving(false);}
 }

 return <>
  {native()&&<div className="actions" role="group" aria-label={t('Modo MCP')}>
   <button disabled={saving} aria-pressed={mode==='share'} onClick={()=>{setMode('share');setNotice('');setError('');}}>{t('Solo lectura')}</button>
   <button disabled={saving} aria-pressed={mode==='edit'} onClick={()=>{if(mode==='edit')return;setChecking(true);setMode('edit');setNotice('');setError('');}}>{t('Edición directa')}</button>
  </div>}
  {mode==='edit'&&<p className="dialogHint">{t('Para crear un CV vacío, guárdalo y activa la edición. Reinicia Codex tras actualizar la aplicación y comprueba que tools/list incluye cv_create.')}</p>}
  <p>{t(mode==='edit'?
   'El asistente podrá crear secciones, entradas, datos personales y una fotografía, completar campos vacíos y guardar cambios de redacción en este CV. Podrá consultar los campos profesionales compartidos y el estado de los campos personales, sin leer sus valores privados, fotografías ni referencias. Cada operación guardada crea una revisión.':
   'Elige qué texto profesional compartir. Los datos de contacto, la foto y las referencias quedan fuera. Revisa si el texto libre incluye datos que prefieres reservar.')}</p>
  {active?<>
   <label className="field">{t('Cliente MCP')}<select value={client} onChange={event=>setClient(event.target.value==='json'?'json':'codex')}>
    <option value="codex">Codex (TOML)</option><option value="json">{t('Claude y otros clientes (JSON)')}</option>
   </select></label>
   <label className="field">{t('Configuración MCP')}<textarea className="aiConfig" rows={6} readOnly value={config}/></label>
   <p className="dialogHint">{t(client==='codex'?'Pega esta configuración en config.toml y reinicia el cliente.':'Añade esta entrada al objeto mcpServers de un cliente que admita servidores locales por stdio.')}</p>
   <div className="actions">
    <button className="primary" onClick={()=>void copyText(config)}><Icon name="copy"/>{t('Copiar configuración')}</button>
    {mode==='edit'?<button className="danger" disabled={saving} onClick={()=>void changeEdit(false)}>{t('Revocar edición')}</button>:
     <button onClick={()=>{setConnection(undefined);setError('');setNotice('');}}>{t('Volver al contexto')}</button>}
   </div>
  </>:mode==='edit'?<>
   {dirty||cv.revision===0?<p className="dialogHint">{t('Guarda este CV para activar la edición por MCP.')}</p>:null}
   <div className="actions"><button className="primary" disabled={dirty||cv.revision===0||saving||checking}
    onClick={()=>void changeEdit(true)}>{t('Activar edición para este CV')}</button></div>
  </>:context.sections.length?<>
   <label className="field">{t('Contenido para compartir')}<select value={selection} disabled={saving} onChange={event=>setSelection(Number(event.target.value))}>
    {context.sections.map((section,index)=><option key={index} value={index}>{section.title}</option>)}
    {context.sections.length>1&&<option value={-1}>{t('Todas las secciones profesionales')}</option>}
   </select></label>
   <label className="field">{t('Texto seleccionado')}<textarea rows={7} readOnly value={full}/></label>
   {clipped&&<p className="dialogHint">{t('Se ha recortado contenido que superaba el límite del contexto.')}</p>}
   {copy.clipped&&<p className="dialogHint">{t('Copiar usa los primeros 2.400 caracteres. El MCP permite consultar el resto del contexto guardado por partes.')}</p>}
   <div className="actions">
    <button className="primary" disabled={!full} onClick={()=>void copyText(copy.text)}><Icon name="copy"/>{t('Copiar texto para IA')}</button>
    {native()&&<button disabled={!full||saving} onClick={()=>void saveContext()}>{t('Guardar conexión MCP')}</button>}
   </div>
  </>:<p>{t('Añade contenido profesional visible en el ATS para compartirlo con un asistente.')}</p>}
  {notice&&<p role="status">{notice}</p>}{error&&<p className="error" role="alert">{error}</p>}
 </>;
}
