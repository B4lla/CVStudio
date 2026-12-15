import {SerialRenderQueue} from './core/pdf-layout';
import {useUi,UiProvider} from './features/i18n';
import {useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {invoke} from '@tauri-apps/api/core';
import {getCurrentWindow} from '@tauri-apps/api/window';
import {duplicateCv,newCv} from './core/model';
import type {CvDocument,Locale} from './core/model';
import {listCvs,saveCv,setTrash,purgeCv,listRevisions,native,listDrafts,putDraft,dropDraft,findExport,listExportIssues,dismissExportIssue,getProfile,setProfile,pruneRevisions,createRelatedVersion,promotePrimary,pruneTrash} from './storage/repository';
import type {Row,Revision,ExportIssue} from './storage/repository';
import {renderEuropass,renderPair,renderVariant,importOwnPdf,MissingEditableAttachment,recoverPdfText} from './pdf/renderer';
import type {PdfFormat,Rendered} from './pdf/renderer';
import {Preview} from './features/Preview';
import {ControlDialog,IconButton} from './features/Controls';
import {Notices} from './features/Notices';
import {PdfReport} from './features/PdfReport';
import {Editor,FieldInput} from './features/Editor';
import {Library} from './features/Library';
import {VersionDialog} from './features/VersionDialog';
import {newFamily,relatedVersion} from './core/organization';
import {PhotoEditor} from './features/PhotoEditor';
import {recoverDraft,sameContent,renderKey,sha256,MAX_PDF_BYTES,MAX_PROJECT_BYTES,profileFromCv,createFromProfile} from './core/workflows';
import {encodeProject,decodeProject,downloadBytes} from './storage/portable';
import {ReusePanel} from './features/ReusePanel';
import {BackupPanel} from './features/BackupPanel';
import {useBackupSchedule} from './features/useBackupSchedule';
import type {Recovery} from './core/recovery';
import {parseCv,validateForExport} from './core/schema';
import './styles/app.css';
type Pair=Awaited<ReturnType<typeof renderPair>>;
const message=(error:unknown)=>error instanceof Error?error.message:String(error);
function App(){const {t,lang,setLang}=useUi();const [versionSource,setVersionSource]=useState<CvDocument>();const [rows,setRows]=useState<Row[]>([]);const [profile,updateProfile]=useState<CvDocument>();const [recovery,setRecovery]=useState<Recovery>();const [backupRefresh,setBackupRefresh]=useState(0);const [cv,setCv]=useState<CvDocument>();const [saved,setSaved]=useState<CvDocument>();const [past,setPast]=useState<CvDocument[]>([]);const [future,setFuture]=useState<CvDocument[]>([]);const [pair,setPair]=useState<Pair>();const [pairKey,setPairKey]=useState<string>();const [partial,setPartial]=useState<{key:string;results:Partial<Record<'visual'|'ats',Rendered>>}>();const [formatErrors,setFormatErrors]=useState<Partial<Record<'visual'|'ats',string>>>({});const [variant,setVariant]=useState<PdfFormat>('visual');const [europass,setEuropass]=useState<{key:string;result:Rendered}>();const [europassError,setEuropassError]=useState('');const [exportingEuropass,setExportingEuropass]=useState(false);const euroQueue=useRef(new SerialRenderQueue());const euroJob=useRef<{key:string;promise:Promise<Rendered>}>();const [editable,setEditable]=useState(true);const [mobilePane,setMobilePane]=useState<'editor'|'preview'>('editor');const [pdfOptions,setPdfOptions]=useState(false);const [rendering,setRendering]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [pdfError,setPdfError]=useState('');const [viewerError,setViewerError]=useState('');const [notice,setNotice]=useState('');const [history,setHistory]=useState<Revision[]>();const [revisionKeep,setRevisionKeep]=useState(30);const current=useRef(cv);current.current=cv;const dirty=!!cv&&!sameContent(cv,saved);const dirtyRef=useRef(dirty);dirtyRef.current=dirty;const closing=useRef(false);const [drafts,setDrafts]=useState<CvDocument[]>([]);const [issues,setIssues]=useState<ExportIssue[]>([]);const [auto,setAuto]=useState(()=>localStorage.getItem('cvstudio.autosave')!=='off');const [draftError,setDraftError]=useState('');const draftQueue=useRef<Promise<void>>(Promise.resolve());const renderQueue=useRef(new SerialRenderQueue());const renderCache=useRef<{key:string;result:Pair}>();const currentKey=useMemo(()=>cv?renderKey(cv,editable):undefined,[cv,editable]);const europassKey=useMemo(()=>cv?renderKey(cv,false):undefined,[cv]);const euroSelected=variant==='europass';const euroFresh=!!europass&&europass.key===europassKey;const hasName=!!cv?.personal.fullName.trim();const fresh=!!pair&&hasName&&pairKey===currentKey&&!rendering;const busyRef=useRef(false);const scheduled=useBackupSchedule(native(),()=>busyRef.current,()=>setBackupRefresh(n=>n+1));const failedSave=useRef<CvDocument>();const refresh=async()=>{const [r,d,i,p]=await Promise.all([listCvs(),listDrafts(),listExportIssues(),getProfile()]);setRows(r);setDrafts(d);setIssues(i);updateProfile(p);};useEffect(()=>{refresh().catch(e=>setError(message(e)));},[]);function select(doc:CvDocument,base:CvDocument|undefined=doc.revision?doc:undefined){euroJob.current=undefined;renderCache.current=undefined;setRecovery(undefined);setVersionSource(undefined);setCv(doc);current.current=doc;setSaved(base);setDraftError('');setPast([]);setFuture([]);setHistory(undefined);setPair(undefined);setPairKey(undefined);setPartial(undefined);setFormatErrors({});setEuropass(undefined);setEuropassError('');setVariant('visual');setRendering(false);setPdfError('');setViewerError('');setMobilePane('editor');setPdfOptions(false);setError('');setNotice('');}
 function edit(next:CvDocument){if(!cv||busyRef.current)return;failedSave.current=undefined;setPast(p=>[...p.slice(-49),cv]);setFuture([]);current.current=next;setCv(next);setNotice('');}
 function undo(){if(!cv||!past.length||busyRef.current)return;const next=past[past.length-1];setFuture(f=>[cv,...f]);setPast(p=>p.slice(0,-1));const doc={...next,revision:cv.revision,updatedAt:cv.updatedAt};current.current=doc;setCv(doc);}
 function redo(){if(!cv||!future.length||busyRef.current)return;setPast(p=>[...p,cv]);const doc={...future[0],revision:cv.revision,updatedAt:cv.updatedAt};current.current=doc;setCv(doc);setFuture(f=>f.slice(1));}
 async function save(){const snapshot=current.current;if(!snapshot||busyRef.current)return;if(document.querySelector('[aria-invalid="true"]')){setError('Corrige las fechas inválidas antes de guardar.');return;}busyRef.current=true;setBusy(true);setError('');try{await draftQueue.current;const doc=await saveCv(snapshot);current.current=doc;setCv(doc);setSaved(doc);setDraftError('');setNotice('Guardado en la biblioteca local');await refresh();}catch(e){failedSave.current=snapshot;setError(message(e));}finally{busyRef.current=false;setBusy(false);}}
 async function back(){if(busyRef.current)return;const snapshot=current.current;if(dirty&&!confirm('Hay cambios sin guardar. ¿Descartarlos y volver a la biblioteca?'))return;await run(async()=>{await draftQueue.current;if(snapshot&&dirty)await dropDraft(snapshot.id);current.current=undefined;renderCache.current=undefined;setCv(undefined);setPair(undefined);setEuropass(undefined);setHistory(undefined);setError('');setNotice('');await refresh();});}
 // Recovery snapshot is independent of autosave; writes are serialized with commits.
 useEffect(()=>{if(!cv||!dirty||busy)return;const snapshot=cv;const timer=window.setTimeout(()=>{if(busyRef.current||current.current!==snapshot)return;draftQueue.current=draftQueue.current.then(async()=>{try{await putDraft(snapshot);setDraftError('');}catch(e){setDraftError(message(e));}});},350);return()=>clearTimeout(timer);},[cv,dirty,busy]);
 useEffect(()=>{if(!auto||!cv||!dirty||busy||failedSave.current===cv)return;const timer=window.setTimeout(()=>{if(document.querySelector('[aria-invalid="true"]'))return;void save();},1800);return()=>clearTimeout(timer);},[auto,cv,dirty,busy]);
 useEffect(()=>{localStorage.setItem('cvstudio.autosave',auto?'on':'off');},[auto]);
 useEffect(()=>{
  setPdfError('');setFormatErrors({});
  if(!cv||!hasName){setRendering(false);return;}
  const key=currentKey!;
  if(renderCache.current?.key===key){
   setPair(renderCache.current.result);setPairKey(key);setRendering(false);return;
  }
  let cancelled=false;
  setRendering(true);
  const timer=window.setTimeout(()=>{
   renderQueue.current.run(async()=>{
    const snapshot=structuredClone(cv),validation=validateForExport(snapshot);
    if(validation.errors.length)throw new Error(validation.errors.join(' '));
    const results:Partial<Record<'visual'|'ats',Rendered>>={},errors:Partial<Record<'visual'|'ats',string>>={};
    for(const format of ['visual','ats'] as const){
     if(cancelled)return undefined;
     try{results[format]=await renderVariant(snapshot,format,format==='visual'&&editable);}
     catch(error){errors[format]=message(error);}
     if(!cancelled){setPartial({key,results:{...results}});setFormatErrors({...errors});setViewerError('');}
    }
    if(!results.visual||!results.ats)return undefined;
    return {visual:results.visual,ats:results.ats,warnings:validation.warnings};
   },()=>cancelled).then(result=>{
    if(cancelled||!result)return;
    renderCache.current={key,result};
    setPair(result);setPairKey(key);setViewerError('');
   }).catch(error=>{if(!cancelled)setPdfError(message(error));})
    .finally(()=>{if(!cancelled)setRendering(false);});
  },450);
  return ()=>{cancelled=true;window.clearTimeout(timer);};
 },[currentKey,hasName,editable]);
 function getEuropass(snapshot:CvDocument,key:string):Promise<Rendered>{
  if(europass?.key===key)return Promise.resolve(europass.result);
  if(euroJob.current?.key===key)return euroJob.current.promise;
  const promise=euroQueue.current.run(()=>renderEuropass(snapshot),()=>renderKey(current.current??snapshot,false)!==key)
   .then(result=>{if(!result)throw new Error('El CV ha cambiado durante la generación. Vuelve a exportar.');return result;});
  euroJob.current={key,promise};
  void promise.then(()=>{if(euroJob.current?.promise===promise)euroJob.current=undefined;},()=>{if(euroJob.current?.promise===promise)euroJob.current=undefined;});
  return promise;
 }
 useEffect(()=>{
  setEuropassError('');
  if(!euroSelected||!cv||!hasName||!europassKey||europass?.key===europassKey)return;
  let cancelled=false;
  const timer=window.setTimeout(()=>{
   getEuropass(cv,europassKey).then(result=>{
    if(!cancelled&&result){setEuropass({key:europassKey,result});setViewerError('');}
   }).catch(error=>{if(!cancelled)setEuropassError(message(error));});
  },450);
  return ()=>{cancelled=true;window.clearTimeout(timer);};
 },[euroSelected,europassKey,hasName]);
 const openDocumentId=cv?.id;
 useEffect(()=>{
  if(!native()||!openDocumentId)return;
  let cancelled=false,inFlight=false;
  async function syncRevision(){
   const snapshot=current.current;
   if(!snapshot?.revision||snapshot.id!==openDocumentId||dirtyRef.current||busyRef.current||inFlight)return;
   inFlight=true;
   try{
    const raw=await invoke<unknown>('read_cv_update',{id:snapshot.id,revision:snapshot.revision});
    if(!raw||cancelled||current.current!==snapshot||dirtyRef.current||busyRef.current)return;
    const updated=parseCv(raw);
    current.current=updated;
    setCv(updated);setSaved(updated);setPast([]);setFuture([]);setHistory(undefined);
    setRows(rows=>rows.map(row=>row.document.id===updated.id?{...row,document:updated}:row));
    setNotice(t('Se han cargado los cambios guardados por MCP.'));
   }catch{/* Retry on the next poll; leave the open CV intact. */}
   finally{inFlight=false;}
  }
  const timer=window.setInterval(()=>void syncRevision(),2000);
  return ()=>{cancelled=true;window.clearInterval(timer);};
 },[openDocumentId,lang]);
 useEffect(()=>{const fn=(e:BeforeUnloadEvent)=>{if(!native()&&dirty){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',fn);return()=>window.removeEventListener('beforeunload',fn);},[dirty]);
 useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(!(e.ctrlKey||e.metaKey)||!cv)return;if(e.key.toLowerCase()==='s'){e.preventDefault();void save();}if(e.key.toLowerCase()==='z'&&!(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)){e.preventDefault();undo();}if(e.key.toLowerCase()==='y'&&!(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)){e.preventDefault();redo();}};window.addEventListener('keydown',fn);return()=>window.removeEventListener('keydown',fn);});
 useEffect(()=>{if(!native())return;const win=getCurrentWindow();let cancelled=false;let unlisten:(()=>void)|undefined;
  void win.onCloseRequested(async event=>{if(closing.current||busyRef.current||dirtyRef.current||document.querySelector('[aria-invalid="true"]')){event.preventDefault();if(closing.current)return;if(busyRef.current){setError('Hay una operación en curso. Espera a que termine antes de cerrar.');return;}const snapshot=current.current;if(!confirm('¿Cerrar la aplicación? Se intentará conservar un borrador de los cambios válidos. El texto de fechas inválidas no se conserva.'))return;closing.current=true;busyRef.current=true;setBusy(true);try{await draftQueue.current;if(snapshot&&dirtyRef.current)await putDraft(snapshot);await win.destroy();}catch(e){setError(`No se pudo conservar el borrador o cerrar: ${message(e)}`);}finally{closing.current=false;busyRef.current=false;setBusy(false);}}}).then(fn=>{if(cancelled)fn();else unlisten=fn;}).catch(e=>setError(message(e)));return()=>{cancelled=true;unlisten?.();};},[]);
 async function run(action:()=>Promise<void>){if(busyRef.current)return;busyRef.current=true;setBusy(true);setError('');try{await action();}catch(e){setError(message(e));try{setIssues(await listExportIssues());}catch{/* preserve original error */}}finally{busyRef.current=false;setBusy(false);}}
 async function updateLibrary(doc:CvDocument){await run(async()=>{if(drafts.some(d=>d.id===doc.id))throw new Error('Recupera o descarta primero el borrador pendiente.');await saveCv(doc);await refresh();});}
 async function createVersion(name:string,locale:Locale,target:string){const source=versionSource;if(!source)return;await run(async()=>{if(drafts.some(d=>d.id===source.id))throw new Error('Recupera o descarta primero el borrador del original.');const grouped=newFamily(source);const child=relatedVersion(grouped,name,locale,target);const committed=await createRelatedVersion(source,child);await refresh();select(committed);setNotice('Versión relacionada guardada.');});}
 async function exportBoth(){if(document.querySelector('[aria-invalid="true"]')){setError('Corrige las fechas inválidas antes de exportar.');return;}if(!fresh||!pair||!cv)return;const snapshot=pair;const source=cv;if(!snapshot.ats.audit?.passed||!snapshot.ats.geometryAudit?.passed||!snapshot.ats.structure.tagged){setError('Exportación bloqueada: el ATS no ha superado las verificaciones.');return;}await run(async()=>{if(!native())throw new Error('La exportación a carpeta requiere ejecutar la aplicación Tauri.');const base=cv.personal.fullName.trim().normalize('NFC').replace(/[^\p{L}\p{N}_ -]/gu,'_').replace(/\s+/g,'_').slice(0,70)||'CV';if(!await invoke<boolean>('export_pair',{base,visual:Array.from(snapshot.visual.bytes),ats:Array.from(snapshot.ats.bytes),snapshot:source}))return;setNotice('Se han guardado ambos PDF y su snapshot local. No se han sobrescrito archivos existentes.');await refresh();});}
 async function exportEuropass(){
  if(document.querySelector('[aria-invalid="true"]')){setError('Corrige las fechas inválidas antes de exportar.');return;}
  const snapshot=current.current;
  if(!snapshot||busyRef.current)return;
  if(!snapshot.personal.fullName.trim()){setError('Introduce el nombre completo.');return;}
  const key=renderKey(snapshot,false);
  const base=Array.from(snapshot.personal.fullName.trim().normalize('NFC').replace(/[^\p{L}\p{N}_ -]/gu,'_').replace(/\s+/g,'_')).slice(0,70).join('')||'CV';
  const name=`${base}_CV_Europass.pdf`;
  await run(async()=>{
   setExportingEuropass(true);setEuropassError('');setViewerError('');
   try{
    let result:Rendered;
    try{result=await getEuropass(snapshot,key);}
    catch(error){const detail=message(error);setEuropassError(detail);throw new Error('Europass: '+detail);}
    if(!current.current||renderKey(current.current,false)!==key)throw new Error('El CV ha cambiado durante la generación. Vuelve a exportar.');
    setEuropass({key,result});
    if(!native()){downloadBytes(result.bytes,name,'application/pdf');setNotice(t('PDF Europass descargado.'));return;}
    const saved=await invoke<boolean>('write_europass',{name,bytes:Array.from(result.bytes)});
    setNotice(t(saved?'PDF Europass guardado.':'Exportación Europass cancelada.'));
   }finally{setExportingEuropass(false);}
  });
 }
 async function importFile(file:File){await run(async()=>{setRecovery(undefined);const isPdf=file.name.toLowerCase().endsWith('.pdf')||file.type==='application/pdf';if(file.size>(isPdf?MAX_PDF_BYTES:MAX_PROJECT_BYTES))throw new Error('Archivo demasiado grande');const bytes=new Uint8Array(await file.arrayBuffer());let imported:CvDocument;let origin:string;if(isPdf){const local=await findExport(await sha256(bytes));if(local){const existing=rows.find(r=>!r.trashed&&r.document.id===local.id);if(existing&&confirm('Se reconoce el PDF. ¿Abrir el proyecto actual? Cancelar permite recuperar el snapshot exacto de exportación.')){select(existing.document);return;}imported=local;origin='snapshot local completo';}else{try{imported=await importOwnPdf(bytes);origin='datos visibles del PDF';}catch(e){if(!(e instanceof MissingEditableAttachment))throw e;const recovered=await recoverPdfText(bytes);parseCv(recovered.document);setRecovery(recovered);return;}}}else{imported=decodeProject(bytes);origin='proyecto editable';}if(confirm(`Importar ${imported.personal.fullName||imported.displayName} (${origin}) como un CV nuevo? No se reemplazará ningún documento.`))select(duplicateCv(imported,`${imported.displayName} (importado)`.slice(0,200)));});}
 function recover(draft:CvDocument){const row=rows.find(r=>r.document.id===draft.id);const r=recoverDraft(draft,row&&!row.trashed?row.document:undefined);select(r.document,r.base);setNotice('Borrador recuperado. Comprueba los datos antes de guardar.');}
 async function backup(zip=false){await run(async()=>{if(!confirm('La copia SQLite contiene datos privados, historial y snapshots. Guarda el archivo en una ubicación segura. ¿Continuar?'))return;const path=await invoke<string|null>(zip?'backup_zip':'backup_library');if(path!==null)setNotice(`${t('Copia de seguridad guardada:')} ${path}`);});}
 async function restoreBackup(file:File){await run(async()=>{if(current.current)throw new Error('Cierra el editor antes de restaurar');if(file.size>32*1024*1024)throw new Error('Backup superior a 32 MiB');if(!confirm(`¿Restaurar ${file.name}? Se sustituirá toda la biblioteca local, incluyendo perfil, historial, borradores y registros. Se creará primero una copia de seguridad de los datos actuales.`))return;const bytes=new Uint8Array(await file.arrayBuffer());const safety=await invoke<string>('restore_library',{bytes:Array.from(bytes)});setRows([]);setDrafts([]);setIssues([]);updateProfile(undefined);setRecovery(undefined);setBackupRefresh(n=>n+1);setNotice(`Biblioteca restaurada. Copia de seguridad anterior: ${safety}`);await refresh();});}
 async function restoreExternalBackup(){await run(async()=>{if(current.current)throw new Error('Cierra el editor antes de restaurar');if(!confirm(t('¿Restaurar una copia externa? Se sustituirá toda la biblioteca y se creará una copia de seguridad previa.')))return;const safety=await invoke<string|null>('restore_external_backup');if(safety===null)return;setRows([]);setDrafts([]);setIssues([]);updateProfile(undefined);setRecovery(undefined);setBackupRefresh(n=>n+1);setNotice(`${t('Biblioteca restaurada. Copia de seguridad anterior:')} ${safety}`);await refresh();});}
 async function restoreManagedBackup(name:string){await run(async()=>{if(current.current)throw new Error('Cierra el editor antes de restaurar');if(!confirm(`¿Restaurar la copia local ${name}? Se sustituirá toda la biblioteca. Se creará una copia de seguridad previa.`))return;const safety=await invoke<string>('restore_managed_backup',{name});setRows([]);setDrafts([]);setIssues([]);updateProfile(undefined);setRecovery(undefined);setBackupRefresh(n=>n+1);setNotice(`Biblioteca restaurada. Copia de seguridad anterior: ${safety}`);await refresh();});}
 async function saveProfile(){const snapshot=current.current;if(!snapshot)return;if(!confirm('¿Guardar una copia independiente de todo este CV como perfil base? Incluye datos ocultos y foto privada. No modifica otros CV.'))return;await run(async()=>{const p=profileFromCv(snapshot);await setProfile(p);updateProfile(p);setNotice('Perfil profesional base actualizado.');});}
 async function exportProject(){const snapshot=current.current;if(!snapshot)return;await run(async()=>{if(!confirm('El proyecto .cv incluye información privada, incluso secciones ocultas y fotografía. ¿Exportarlo?'))return;const bytes=encodeProject(snapshot);const name=`${snapshot.displayName.replace(/[^\p{L}\p{N}_ -]/gu,'_').slice(0,70)||'CV'}.cv`;if(native()){if(!await invoke<boolean>('write_project',{name,bytes:Array.from(bytes)}))return;setNotice('Proyecto privado guardado.');}else downloadBytes(bytes,name,'application/json');});}

 const selectedPartial=variant!=='europass'&&partial?.key===currentKey?partial?.results[variant]:undefined;
 const resultError=variant==='europass'?europassError:pdfError||formatErrors[variant]||'';
 const result=variant==='europass'?(resultError&&!euroFresh?undefined:europass?.result):selectedPartial??(resultError?undefined:pair?.[variant]);
 const resultFresh=euroSelected?euroFresh:!!selectedPartial||fresh;
 const warnings=resultFresh?[...new Set([...(euroSelected?[]:pair?.warnings??[]),...(result?.warnings??[])])]:[];
 return <div className={cv?'appShell editing':'appShell'}>
 <header className="topbar">
  <div className="documentBar">
   {cv&&<button className="quiet" disabled={busy} onClick={back}>‹ {t("Mis CV")}</button>}
   {cv?<><span className="docTitle" title={cv.displayName}>{cv.displayName}</span><span className="status">{busy?t("Procesando…"):dirty?t("Cambios sin guardar"):t("Guardado")}</span></>:<span className="brand"><img src="/cv-studio.svg" alt="" width={28} height={28}/>CV Studio</span>}
  </div>
  <div className="appTools">
   {!cv&&<label className="uiLanguage"><select aria-label={t("Idioma de interfaz")} value={lang} onChange={event=>setLang(event.target.value==='en'?'en':'es')}><option value="es">ES</option><option value="en">EN</option></select></label>}
   <Notices items={[
    {label:t('Operación'),text:error,level:'error',dismiss:()=>setError('')},
    {label:t('Borrador'),text:draftError,level:'error'},
    {label:t('Generación del PDF'),text:resultError,level:'error'},
    ...(['visual','ats'] as const).filter(format=>format!==variant&&formatErrors[format]).map(format=>({label:'PDF '+format.toUpperCase(),text:formatErrors[format]!,level:'error' as const})),
    {label:t('Vista previa'),text:viewerError,level:'error'},
    ...warnings.map(text=>({label:t('PDF'),text,level:'warning' as const})),
    {label:t('Operación'),text:notice,level:'info',dismiss:()=>setNotice('')},
   ]}/>
   {cv&&<><div className="historyTools">
    <IconButton icon="undo" label={t("Deshacer")} disabled={busy||!past.length} onClick={undo}/>
    <IconButton icon="redo" label={t("Rehacer")} disabled={busy||!future.length} onClick={redo}/>
   </div><button disabled={busy||!dirty} onClick={()=>void save()}>{t("Guardar")}</button>
   <button className="primary" disabled={busy||(euroSelected?!hasName:!fresh||!native())}
    title={!euroSelected&&!native()?t('Disponible en la aplicación de escritorio'):undefined}
    onClick={()=>void (euroSelected?exportEuropass():exportBoth())}>{t(euroSelected?(exportingEuropass?'Exportando Europass…':'Exportar Europass'):'Exportar ambos PDF')}</button></>}
  </div>
 </header>{!cv?<><div className="library recoveryPanel"><label><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/> {t("Autoguardado")}</label>{native()&&<BackupPanel busy={busy||scheduled.running} schedule={scheduled.schedule} onSchedule={scheduled.update} scheduleStatus={scheduled.status} refreshToken={backupRefresh} onBackup={()=>void backup()} onBackupZip={()=>void backup(true)} onRestore={f=>void restoreBackup(f)} onRestoreManaged={name=>void restoreManagedBackup(name)} onRestoreExternal={()=>void restoreExternalBackup()} onRun={action=>void run(action)}/>}<section><h2>{t("Perfil profesional base")}</h2>{profile?<><p>{profile.personal.fullName||'Perfil sin nombre'} · {profile.sections.length} secciones</p><div className="actions"><button disabled={busy} onClick={()=>select(createFromProfile(profile))}>{t("Crear CV desde perfil")}</button><button disabled={busy} onClick={()=>void run(async()=>{if(confirm('¿Eliminar el perfil base? Los currículums existentes no se modificarán.')){await setProfile(null);updateProfile(undefined);setNotice('Perfil base eliminado.');}})}>{t("Eliminar perfil")}</button></div></>:<p>Abre un CV y guárdalo como perfil reutilizable desde el editor.</p>}</section>{recovery&&<section className="section" aria-label="Revisión de importación parcial"><h2>{t("Revisión de recuperación textual")}</h2><p>{recovery.recognizedHeadings} encabezados reconocidos · {recovery.document.personal.fullName}</p>{recovery.warnings.length>0&&<details className="recoveryWarnings"><summary>{t("Avisos")} ({new Set(recovery.warnings).size})</summary><ul>{[...new Set(recovery.warnings)].map(w=><li key={w}>{w}</li>)}</ul></details>}<label className="field">{t("Texto original extraído")}<textarea readOnly className="recoveryText" value={recovery.rawText}/></label><div className="actions"><button disabled={busy} onClick={()=>setRecovery(undefined)}>{t("Cancelar importación")}</button><button disabled={busy} className="primary" onClick={()=>{select(recovery.document);setNotice('Importación parcial. Revisa y reclasifica los bloques antes de exportar.');}}>{t("Abrir borrador para revisión")}</button></div></section>}{drafts.length>0&&<section><h2>{t("Borradores recuperables")}</h2>{drafts.map(d=><div className="actions" key={d.id}><span>{d.displayName} · {d.personal.fullName}</span><button disabled={busy} onClick={()=>recover(d)}>{t("Recuperar")}</button><button disabled={busy} onClick={()=>void run(async()=>{if(confirm('¿Eliminar el borrador?')){await dropDraft(d.id);await refresh();}})}>{t("Descartar")}</button></div>)}</section>}{issues.length>0&&<section><h2>{t("Exportaciones interrumpidas o fallidas")}</h2>{issues.map(i=><div key={i.id} className="section"><p>{i.base} · {i.status}</p><small>{i.folder}</small><p>Comprueba ambos PDF y los temporales .cvstudio-{i.id} antes de retirar este aviso.</p><button disabled={busy} onClick={()=>void run(async()=>{if(!await invoke<boolean>('reconcile_export',{id:i.id}))return;await refresh();setNotice('Ambos PDF coinciden; snapshot recuperable.');})}>{t("Verificar y recuperar registro")}</button><button disabled={busy} onClick={()=>void run(async()=>{if(!confirm('Se intentará publicar solo los PDF ausentes desde temporales que coincidan con su hash. No se sobrescribirán PDF. Se limpiarán únicamente los temporales cuyo hash coincida, tras verificar ambos PDF. ¿Continuar?'))return;if(!await invoke<boolean>('recover_export_files',{id:i.id}))return;await refresh();setNotice('Exportación recuperada y verificada. Se ha intentado limpiar los temporales coincidentes.');})}>{t("Recuperar PDF ausentes")}</button><button disabled={busy} onClick={()=>void run(async()=>{if(confirm('¿Retirar el aviso sin modificar archivos?')){await dismissExportIssue(i.id);await refresh();}})}>{t("Retirar aviso")}</button></div>)}</section>}</div><fieldset disabled={busy}>{versionSource&&<div className="library"><VersionDialog key={versionSource.id} source={versionSource} busy={busy} onCancel={()=>setVersionSource(undefined)} onCreate={(name,locale,target)=>void createVersion(name,locale,target)}/></div>}<Library onPrimary={doc=>void run(async()=>{if(confirm(t("¿Establecer este CV como principal del grupo?"))){await promotePrimary(doc);await refresh();}})} onPrune={days=>void run(async()=>{if(confirm(t("¿Eliminar definitivamente los CV antiguos de la papelera, junto con su historial y registros de exportación? No se eliminarán archivos PDF del disco. Se conservan los borradores y exportaciones interrumpidas."))){const count=await pruneTrash(days);setNotice(`${t("CV eliminados")}: ${count}`);await refresh();}})} update={doc=>void updateLibrary(doc)} version={doc=>setVersionSource(doc)} rows={rows} open={doc=>{const d=drafts.find(v=>v.id===doc.id);if(d&&confirm('Existe un borrador de este CV. ¿Recuperarlo?'))recover(d);else select(doc);}} create={()=>select(newCv())} duplicate={doc=>select(duplicateCv(doc))} trash={row=>void run(async()=>{if(!row.trashed&&!confirm('¿Mover el CV a la papelera?'))return;await setTrash(row.document.id,!row.trashed);await refresh();})} purge={row=>void run(async()=>{if(confirm('¿Eliminar permanentemente el CV y su historial?')){await purgeCv(row.document.id);await refresh();}})} importFile={file=>void importFile(file)}/></fieldset></>:<main className="workspace" data-pane={mobilePane}>
  <div className="mobilePanes" role="group" aria-label={t('Área de trabajo')}>
   <button aria-pressed={mobilePane==='editor'} onClick={()=>setMobilePane('editor')}>{t('Editor')}</button>
   <button aria-pressed={mobilePane==='preview'} onClick={()=>setMobilePane('preview')}>{t('Vista previa')}</button>
  </div>
  <div className="formPane" aria-label={t('Editor')}><fieldset disabled={busy}>
   <Editor key={cv.id} cv={cv} dirty={dirty} onChange={edit}
    photo={<PhotoEditor photo={cv.photo} onChange={photo=>edit({...cv,photo})}/>}
    settings={<>
     <div className="formGrid"><FieldInput label="Nombre interno del CV" value={cv.displayName} onChange={displayName=>edit({...cv,displayName})}/>
      <label className="field">{t('Idioma del documento')}<select value={cv.locale} onChange={event=>edit({...cv,locale:event.target.value as Locale})}>
       <option value="es-ES">Español</option><option value="en-GB">English</option>
      </select></label>
      <label className="field">{t('Idioma de interfaz')}<select value={lang} onChange={event=>setLang(event.target.value==='en'?'en':'es')}>
       <option value="es">Español</option><option value="en">English</option>
      </select></label>
     </div>
     <div className="documentOptions">{cv.family&&<><p>{cv.family.primary?t("CV principal"):t("Versión relacionada")}</p><FieldInput label={t("Puesto u objetivo de la versión")} value={cv.family.target} onChange={target=>edit({...cv,family:{...cv.family!,target}})}/></>}<label><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/> {t("Autoguardado")}</label><label><input type="checkbox" checked={cv.favorite} onChange={e=>edit({...cv,favorite:e.target.checked})}/> {t("Favorito")}</label><label><input type="checkbox" checked={cv.archived} onChange={e=>edit({...cv,archived:e.target.checked})}/> {t("Archivado")}</label><FieldInput label={t("Etiquetas (separadas por comas)")} value={cv.tags.join(',')} onChange={v=>edit({...cv,tags:v.split(',')})}/><label className="field">{t("Densidad visual")}<select value={cv.settings.visualDensity} onChange={e=>edit({...cv,settings:{...cv.settings,visualDensity:e.target.value as 'normal'|'compact'}})}><option value="normal">{t("Normal")}</option><option value="compact">{t("Compacta")}</option></select></label></div>
     <div className="actions"><button disabled={busy} onClick={()=>void exportProject()}>{t('Exportar proyecto .cv')}</button></div>
     <ReusePanel rows={rows} profile={profile} cv={cv} onChange={edit} onSaveProfile={()=>void saveProfile()}/>
     <details className="inlineDisclosure"><summary>{t("Historial local")}</summary><button disabled={!cv.revision} onClick={()=>void run(async()=>setHistory(await listRevisions(cv.id)))}>{t("Consultar revisiones")}</button><div className="actions"><label className="field">{t("Conservar últimas revisiones")}<input type="number" min={1} max={200} value={revisionKeep} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=200)setRevisionKeep(n);}}/></label><button disabled={dirty||busy||!cv.revision} onClick={()=>void run(async()=>{if(!confirm(`¿Eliminar revisiones antiguas y conservar las ${revisionKeep} más recientes? Los snapshots de exportación no se eliminarán.`))return;const count=await pruneRevisions(cv.id,revisionKeep);setHistory(await listRevisions(cv.id));setNotice(`${count} revisiones antiguas eliminadas.`);})}>{t("Aplicar retención")}</button></div>{history?.map(r=><div key={r.revision} className="actions"><span>Rev. {r.revision} · {new Date(r.createdAt).toLocaleString('es-ES')}</span><button onClick={()=>{if(confirm('¿Cargar esta revisión como cambios pendientes?'))edit({...r.document,revision:cv.revision,updatedAt:cv.updatedAt});}}>{t("Restaurar")}</button></div>)}</details>
    </>}
   />
  </fieldset></div><aside className="previewPane" aria-label={t('Vista previa')}>
  <div className="previewHead">
   <div className="tabs" role="group" aria-label={t('Formato del PDF')}>
    <button aria-pressed={variant==='visual'} onClick={()=>{setViewerError('');setVariant('visual');}}>Visual</button>
    <button aria-pressed={variant==='ats'} onClick={()=>{setViewerError('');setVariant('ats');}}>ATS</button>
    <button aria-pressed={euroSelected} onClick={()=>{setViewerError('');setVariant('europass');}}>Europass</button>
   </div>
   <IconButton icon="settings" label={t('Opciones del PDF')} onClick={()=>setPdfOptions(true)}/>
   {pdfOptions&&<ControlDialog title={t('Opciones del PDF')} close={()=>setPdfOptions(false)} closeLabel={t('Cerrar')}>
    {euroSelected?<p className="dialogHint">{t('Formato inspirado en Europass Template 4. Incluye los datos visibles en un XML adjunto.')}</p>:<>
     <label className="privacy"><input type="checkbox" checked={editable} disabled={busy} onChange={event=>setEditable(event.target.checked)}/> {t('Incluir datos para reimportar el PDF visual')}</label>
     <p className="dialogHint">{t('El PDF visual incluye los datos visibles en JSON y XML. Desactiva esta opción para exportar ambos archivos limpios.')}</p>
    </>}
    {resultFresh&&result&&<PdfReport result={result}/>}
   </ControlDialog>}
  </div>
  <Preview key={cv.id} result={result} updating={hasName&&!resultFresh&&!resultError}
   failed={!!(resultError||viewerError)} errorDetail={resultError||viewerError} needsName={!hasName} onError={setViewerError}/>
 </aside></main>}</div>}
createRoot(document.getElementById('root')!).render(<UiProvider><App/></UiProvider>);
