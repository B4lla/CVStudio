import {useEffect,useMemo,useState} from 'react';
import {project} from '../core/projection';
import type {DragEvent,ReactNode} from 'react';
import {bulkVisibility,moveEntry,moveSection,removeEntries,removeSection} from '../core/organization';
import {arrayFields,catalog,fieldLabels,kinds} from '../core/catalog';
import type {Field,Kind} from '../core/catalog';
import {dateInput,fieldsOf,id,newEntry,newSection,parseDate,reorder,sortedEntries,sortedSections} from '../core/model';
import type {CvDocument,DateRange,Entry,Section,Visibility} from '../core/model';
import {ControlDialog,Icon,IconButton} from './Controls';
import {AiPanel} from './AiPanel';
import {useUi} from './i18n';

export function FieldInput({label,value,onChange,multi=false}:{label:string;value:string;onChange:(value:string)=>void;multi?:boolean}){
 const {t}=useUi();
 return <label className="field"><span>{t(label)}</span>
  {multi?<textarea rows={3} value={value} onChange={event=>onChange(event.target.value)}/>:
   <input value={value} onChange={event=>onChange(event.target.value)}/>}
 </label>;
}

function DateField({label,value,onChange,disabled=false}:{label:string;value:string;onChange:(value:ReturnType<typeof parseDate>)=>void;disabled?:boolean}){
 const {t}=useUi();
 const [draft,setDraft]=useState<string|null>(null);
 const invalid=!disabled&&draft!==null&&draft!==''&&!parseDate(draft);
 useEffect(()=>{if(disabled)setDraft(null);},[disabled]);
 return <label className="field"><span>{t(label)}</span><input disabled={disabled} value={disabled?value:draft??value}
  placeholder={t('2024 o 2024-06')} aria-invalid={invalid} onChange={event=>{
   const next=event.target.value;
   setDraft(next);
   const date=parseDate(next);
   if(!next||date)onChange(date);
  }} onBlur={()=>{if(!invalid)setDraft(null);}}/>
  {invalid&&<small role="alert">{t('Fecha inválida; no se ha aplicado.')}</small>}
 </label>;
}

function Dates({value,onChange}:{value:DateRange;onChange:(value:DateRange)=>void}){
 const {t}=useUi();
 return <div className="dates">
  <DateField label="Inicio (AAAA-MM-DD)" value={dateInput(value.start)} onChange={start=>onChange({...value,start})}/>
  <DateField label="Fin (AAAA-MM-DD)" value={dateInput(value.end)} disabled={value.current} onChange={end=>onChange({...value,end})}/>
  <label><input type="checkbox" checked={value.current} onChange={event=>{
   const current=event.target.checked;
   onChange({...value,current,end:current?undefined:value.end});
  }}/> {t('Actualidad')}</label>
 </div>;
}

const extraFields=new Set<Field>(['modality','responsibilities','technologies','url','grade','eqfLevel','credentialId','certificate','duration']);

function EntryForm({entry,onChange}:{entry:Entry;onChange:(entry:Entry)=>void}){
 const {t}=useUi();
 const fields=fieldsOf(entry);
 const available:readonly Field[]=catalog[entry.kind].fields;
 const update=(field:Field,value:unknown)=>onChange({...entry,fields:{...entry.fields,[field]:value}} as Entry);
 function render(field:Field){
  if(field==='dates')return <Dates key={field} value={(fields.dates as DateRange|undefined)??{current:false}} onChange={value=>update(field,value)}/>;
  if(field==='permission')return <label key={field} className="wideField"><input type="checkbox"
   checked={fields.permission===true} onChange={event=>update(field,event.target.checked)}/> {t('Permiso explícito para compartir esta referencia')}</label>;
  if((field==='level'&&entry.kind==='language')||field==='eqfLevel'){
   const language=field==='level';
   const choices=language?['native','A1','A2','B1','B2','C1','C2']:['1','2','3','4','5','6','7','8'];
   return <label key={field} className="field">{t(language?'Nivel MCER':'Nivel EQF')}
    <select value={String(fields[field]??'')} onChange={event=>update(field,event.target.value)}>
     <option value="">{t('Sin indicar')}</option>{choices.map(value=><option key={value} value={value}>{value==='native'?t('Lengua materna'):value}</option>)}
    </select>
   </label>;
  }
  const list=(arrayFields as readonly string[]).includes(field);
  const value=list?(fields[field] as string[]|undefined)?.join('\n')??'':String(fields[field]??'');
  return <FieldInput key={field} label={t(fieldLabels[field])+(list?t(' (una por línea)'):'')} value={value}
   multi={list||field==='description'} onChange={next=>update(field,list?next.split('\n'):next)}/>;
 }
 const primary=available.filter(field=>!extraFields.has(field));
 const extra=available.filter(field=>extraFields.has(field));
 return <>
  <div className="formGrid entryFields">{primary.map(render)}</div>
  {extra.length>0&&<details className="inlineDisclosure"><summary>{t('Más campos')}</summary><div className="formGrid entryFields">{extra.map(render)}</div></details>}
 </>;
}

function VisibilityOptions({value,onChange,includeEnabled=true}:{value:Visibility;onChange:(value:Visibility)=>void;includeEnabled?:boolean}){
 const {t}=useUi();
 return <div className="visibilityChoices">
  {includeEnabled&&<label><input type="checkbox" checked={value.enabled} onChange={event=>onChange({...value,enabled:event.target.checked})}/> {t('Visible')}</label>}
  <label><input type="checkbox" checked={value.visual!==false} onChange={event=>onChange({...value,visual:event.target.checked})}/> Visual</label>
  <label><input type="checkbox" checked={value.ats!==false} onChange={event=>onChange({...value,ats:event.target.checked})}/> ATS</label>
 </div>;
}

type SectionProps={
 section:Section;visibleVisual:ReadonlySet<string>;visibleAts:ReadonlySet<string>;openEntry:string;onOpenEntry:(id:string,focus?:boolean)=>void;onChange:(section:Section)=>void;
 remove:()=>void;removeSelected:(ids:string[])=>void;move:(direction:number)=>void;dropSection:(id:string)=>void;
 first:boolean;last:boolean;manualBreaks:string[];toggleBreak:(id:string)=>void;canAdd:boolean;
};

function SectionEditor({section,visibleVisual,visibleAts,openEntry,onOpenEntry,onChange,remove,removeSelected,move,dropSection,first,last,manualBreaks,toggleBreak,canAdd}:SectionProps){
 const {t,lang}=useUi();
 const [settings,setSettings]=useState<string>();
 const [selecting,setSelecting]=useState(false);
 const [selected,setSelected]=useState<string[]>([]);
 const entries=sortedEntries(section);
 const selectedIds=selected.filter(value=>entries.some(entry=>entry.id===value));
 const settingEntry=entries.find(entry=>entry.id===settings);
 const sectionTitle=section.titleOverride||catalog[section.kind][lang];
 const changeEntry=(entry:Entry)=>onChange({...section,entries:section.entries.map(item=>item.id===entry.id?entry:item)});
 const nextOrder=()=>Math.max(-1,...entries.map(entry=>entry.order))+1;
 const append=(entry:Entry)=>{onChange({...section,entries:[...section.entries,entry]});onOpenEntry(entry.id,true);};
 const toggleSelect=(value:string)=>setSelected(previous=>previous.includes(value)?previous.filter(item=>item!==value):[...previous,value]);
 const close=()=>setSettings(undefined);
 const moveEntryBy=(index:number,direction:number)=>onChange({
  ...section,manualOrder:true,entries:reorder(entries.map((entry,order)=>({...entry,order})),index,index+direction)
 });
 const entryTitle=(entry:Entry,index:number)=>{
  const fields=fieldsOf(entry);
  return String(fields.position||fields.qualification||fields.title||fields.organization||`${t('Elemento')} ${index+1}`);
 };
 const drag=(event:DragEvent,type:string,value:string)=>{
  event.dataTransfer.setData(type,value);
  event.dataTransfer.effectAllowed='move';
 };
 const sectionType='application/x-cvstudio-section',entryType='application/x-cvstudio-entry';
 const sectionLimit=section.entries.length>=500||!canAdd;
 const addSelection=()=>{setSelecting(true);setSelected([]);close();};
 return <section className="cvSection" onDragOver={event=>{if(event.dataTransfer.types.includes(sectionType))event.preventDefault();}}
  onDrop={event=>{const source=event.dataTransfer.getData(sectionType);if(source){event.preventDefault();dropSection(source);}}}>
  <header className="cvSectionHead">
   <span className="dragHandle" draggable onDragStart={event=>drag(event,sectionType,section.id)} title={t('Arrastra a otra sección')}><Icon name="grip"/></span>
   <h3>{sectionTitle}</h3>
   <div className="editorTools">
    {entries.length>0&&<IconButton icon="plus" label={t('Añadir elemento')} disabled={sectionLimit} onClick={()=>append(newEntry(section.kind,nextOrder()))}/>}
    <IconButton icon="settings" label={`${t('Ajustes de sección')} · ${sectionTitle}`} onClick={()=>setSettings(section.id)}/>
   </div>
  </header>
  {selecting&&<div className="selectionBar">
   <label><input type="checkbox" checked={!!entries.length&&selectedIds.length===entries.length} onChange={event=>setSelected(event.target.checked?entries.map(entry=>entry.id):[])}/> {t('Seleccionar todos')} ({selectedIds.length})</label>
   <button disabled={!selectedIds.length} onClick={()=>setSettings('bulk')}>{t('Editar selección')}</button>
   <IconButton icon="close" label={t('Cancelar selección')} onClick={()=>{setSelecting(false);setSelected([]);}}/>
  </div>}
  {entries.length===0&&<button className="quiet addEmptyEntry" disabled={sectionLimit} onClick={()=>append(newEntry(section.kind,nextOrder()))}><Icon name="plus"/>{t('Añadir elemento')}</button>}
  {entries.map((entry,index)=>{
   const visual=visibleVisual.has(entry.id),ats=visibleAts.has(entry.id);
   const fields=fieldsOf(entry);
   const populated=Object.values(fields).some(value=>typeof value==='string'?!!value.trim():Array.isArray(value)?value.some(v=>typeof v==='string'&&!!v.trim()):value!==null&&value!==undefined&&value!==false);
   const omitted=populated&&(!visual||!ats);
   const expanded=entry.id===openEntry, contentId=`entry-fields-${entry.id}`;
   return <div className="cvEntry" key={entry.id} onDragOver={event=>{if(event.dataTransfer.types.includes(entryType))event.preventDefault();}}
    onDrop={event=>{const source=event.dataTransfer.getData(entryType);if(source){event.preventDefault();event.stopPropagation();onChange(moveEntry(section,source,entry.id));}}}>
    <div className="cvEntryHead">
     {selecting?<input type="checkbox" aria-label={`${t('Seleccionar')} ${entryTitle(entry,index)}`} checked={selectedIds.includes(entry.id)} onChange={()=>toggleSelect(entry.id)}/>:
      <span className="dragHandle" draggable title={t('Arrastra a otro elemento de la sección')} onDragStart={event=>drag(event,entryType,entry.id)}><Icon name="grip"/></span>}
     <button className="entryToggle" aria-expanded={expanded} aria-controls={contentId} onClick={()=>onOpenEntry(expanded?'':entry.id)}>
      <Icon name={expanded?'down':'right'}/><span>{entryTitle(entry,index)}</span>
     </button>
     <IconButton icon="settings" label={`${t('Ajustes de elemento')} · ${entryTitle(entry,index)}`} onClick={()=>setSettings(entry.id)}/>
    </div>
    {omitted&&<small className="dialogHint">{t(visual?'Solo en Visual y Europass':ats?'Solo en ATS':'No aparece en los PDF: revisa contenido, visibilidad o permisos.')}</small>}
    <div id={contentId} className="cvEntryBody" hidden={!expanded}><EntryForm entry={entry} onChange={changeEntry}/></div>
   </div>;
  })}
  {settings===section.id&&<ControlDialog title={`${t('Ajustes de sección')} · ${sectionTitle}`} close={close} closeLabel={t('Cerrar')}>
   <div className="dialogActions">
    <IconButton icon="up" label={t('Subir sección')} disabled={first} onClick={()=>move(-1)}/>
    <IconButton icon="down" label={t('Bajar sección')} disabled={last} onClick={()=>move(1)}/>
    {entries.length>0&&<button onClick={addSelection}>{t('Seleccionar elementos')}</button>}
    <IconButton icon="trash" className="danger" label={t('Eliminar sección')} onClick={remove}/>
   </div>
   <FieldInput label="Título visual (opcional)" value={section.titleOverride??''} onChange={titleOverride=>onChange({...section,titleOverride})}/>
   {section.kind==='custom'&&<label className="field">{t('Categoría ATS')}<select value={section.atsCategory??'custom'} onChange={event=>onChange({...section,atsCategory:event.target.value as Kind})}>
    {kinds.map(kind=><option key={kind} value={kind}>{catalog[kind][lang]}</option>)}
   </select></label>}
   <VisibilityOptions value={section.visibility} onChange={visibility=>onChange({...section,visibility})}/>
   <label className="dialogCheck"><input type="checkbox" checked={section.manualOrder} onChange={event=>onChange({...section,manualOrder:event.target.checked})}/> {t('Orden manual')}</label>
   <label className="dialogCheck"><input type="checkbox" checked={manualBreaks.includes(section.id)} onChange={()=>toggleBreak(section.id)}/> {t('Nueva página visual')}</label>
  </ControlDialog>}
  {settingEntry&&<ControlDialog title={`${t('Ajustes de elemento')} · ${entryTitle(settingEntry,entries.indexOf(settingEntry))}`} close={close} closeLabel={t('Cerrar')}>
   <div className="dialogActions">
    <IconButton icon="up" label={t('Subir')} disabled={entries[0]===settingEntry} onClick={()=>moveEntryBy(entries.indexOf(settingEntry),-1)}/>
    <IconButton icon="down" label={t('Bajar')} disabled={entries.at(-1)===settingEntry} onClick={()=>moveEntryBy(entries.indexOf(settingEntry),1)}/>
    <IconButton icon="copy" label={t('Duplicar')} disabled={sectionLimit} onClick={()=>{close();append({...structuredClone(settingEntry),id:id(),order:nextOrder()});}}/>
    <IconButton icon="trash" label={t('Quitar')} className="danger" onClick={()=>{close();removeSelected([settingEntry.id]);}}/>
   </div>
   <VisibilityOptions value={settingEntry.visibility} onChange={visibility=>changeEntry({...settingEntry,visibility})}/>
   <label className="dialogCheck"><input type="checkbox" checked={manualBreaks.includes(settingEntry.id)} onChange={()=>toggleBreak(settingEntry.id)}/> {t('Nueva página visual')}</label>
   <details className="inlineDisclosure">
    <summary>{t('Visibilidad por campo')}</summary>
    {(catalog[settingEntry.kind].fields as readonly Field[]).filter(field=>field!=='permission').map(field=><div className="visibilityRow" key={field}>
     <span>{t(fieldLabels[field])}</span><VisibilityOptions value={settingEntry.fieldVisibility?.[field]??{enabled:true}}
      onChange={value=>changeEntry({...settingEntry,fieldVisibility:{...settingEntry.fieldVisibility,[field]:value}})}/>
    </div>)}
   </details>
  </ControlDialog>}
  {settings==='bulk'&&<ControlDialog title={t('Editar selección')} close={close} closeLabel={t('Cerrar')}>
   <div className="bulkChoices">
    {([
     ['enabled',true,'Mostrar'],['enabled',false,'Ocultar'],['visual',true,'Mostrar en Visual'],['visual',false,'Ocultar en Visual'],
     ['ats',true,'Mostrar en ATS'],['ats',false,'Ocultar en ATS'],
    ] as const).map(([field,value,label])=><button key={label} onClick={()=>{onChange(bulkVisibility(section,selectedIds,field,value));close();}}>{t(label)}</button>)}
    <button className="danger" onClick={()=>{if(confirm(t('¿Quitar los elementos seleccionados? Puedes deshacerlo.'))){removeSelected(selectedIds);setSelected([]);close();}}}>{t('Quitar seleccionados')}</button>
   </div>
  </ControlDialog>}
 </section>;
}

const personalFields={
 fullName:'Nombre y apellidos',headline:'Título profesional',email:'Correo electrónico',phone:'Teléfono',city:'Ciudad',country:'País',
 address:'Dirección (solo visual)',nationality:'Nacionalidad (solo visual)',workPermit:'Permiso de trabajo (solo visual)',
} as const;
type PersonalField=keyof typeof personalFields;
const mainPersonal:PersonalField[]=['fullName','headline','email','phone','city','country'];
const optionalPersonal:PersonalField[]=['address','nationality','workPermit'];
const commonSections:Kind[]=['experience','education','technicalSkill','language','project','certification'];

export function Editor({cv,dirty,onChange,photo,settings}:{cv:CvDocument;dirty:boolean;onChange:(cv:CvDocument)=>void;photo:ReactNode;settings:ReactNode}){
 const {t,lang}=useUi();
 const [dialog,setDialog]=useState<'new'|'personal'|'summary'|'photo'|'document'|'ai'>();
 const [openEntry,setOpenEntry]=useState('');
 const [focusEntry,setFocusEntry]=useState('');
 const personal=cv.personal;
 const sections=sortedSections(cv);
 const visibleIds=useMemo(()=>({
  visual:new Set(project(cv,'visual').sections.flatMap(s=>s.blocks.map(b=>b.id))),
  ats:new Set(project(cv,'ats').sections.flatMap(s=>s.blocks.map(b=>b.id))),
 }),[cv]);
 const canAdd=sections.reduce((count,section)=>count+section.entries.length,0)<1000;
 const patch=(value:Partial<CvDocument>)=>onChange({...cv,...value});
 const patchPersonal=(value:Partial<CvDocument['personal']>)=>patch({personal:{...personal,...value}});
 const close=()=>setDialog(undefined);
 function open(id:string,focus=false){setOpenEntry(id);if(focus)setFocusEntry(id);}
 useEffect(()=>{
  if(!focusEntry)return;
  document.getElementById(`entry-fields-${focusEntry}`)?.querySelector<HTMLElement>('input, textarea, select')?.focus();
  setFocusEntry('');
 },[focusEntry]);
 function addSection(kind:Kind){
  const section=newSection(kind,Math.max(-1,...sections.map(item=>item.order))+1);
  if(canAdd)section.entries=[newEntry(kind,0)];
  patch({sections:[...cv.sections,section]});
  close();
  if(section.entries[0])open(section.entries[0].id,true);
 }
 const personalInput=(field:PersonalField)=><FieldInput key={field} label={personalFields[field]} value={personal[field]}
  onChange={value=>patchPersonal({[field]:value,...(field==='fullName'?{nameParts:undefined}:{})})}/>;
 return <div className="editor">
  <div className="editorHeading"><h1>{t('Editor')}</h1><div className="editorTools">
   <button className="quiet" onClick={()=>setDialog('ai')} aria-haspopup="dialog"><Icon name="spark"/>{t('Compartir con IA')}</button>
   <IconButton icon="settings" label={t('Ajustes del CV')} onClick={()=>setDialog('document')}/>
  </div></div>
  <section className="editorBlock">
   <header><h2>{t('Datos personales')}</h2><div className="editorTools">
    <IconButton icon="photo" label={t('Fotografía')} onClick={()=>setDialog('photo')}/>
    <IconButton icon="settings" label={t('Más datos y privacidad')} onClick={()=>setDialog('personal')}/>
   </div></header>
   <div className="formGrid">{mainPersonal.map(personalInput)}</div>
  </section>
  <section className="editorBlock">
   <header><h2>{t('Perfil profesional')}</h2><IconButton icon="settings" label={t('Visibilidad del perfil')} onClick={()=>setDialog('summary')}/></header>
   <FieldInput label="Resumen" value={cv.summary} multi onChange={summary=>patch({summary})}/>
  </section>
  <section className="editorBlock">
   <header><h2>{t('Secciones')}</h2><button className="primary" disabled={sections.length>=100} onClick={()=>setDialog('new')}><Icon name="plus"/>{t('Añadir sección')}</button></header>
   {sections.map((section,index)=><SectionEditor key={section.id} section={section} visibleVisual={visibleIds.visual} visibleAts={visibleIds.ats} openEntry={openEntry} onOpenEntry={open}
    first={index===0} last={index===sections.length-1} canAdd={canAdd}
    onChange={next=>patch({sections:cv.sections.map(item=>item.id===next.id?next:item)})}
    move={direction=>patch({sections:reorder(sections,index,index+direction)})} dropSection={source=>onChange(moveSection(cv,source,section.id))}
    remove={()=>{if(confirm(t('¿Eliminar esta sección? Puedes deshacer el cambio.')))onChange(removeSection(cv,section.id));}}
    removeSelected={ids=>onChange(removeEntries(cv,section.id,ids))} manualBreaks={cv.settings.manualBreaks}
    toggleBreak={id=>patch({settings:{...cv.settings,manualBreaks:cv.settings.manualBreaks.includes(id)?cv.settings.manualBreaks.filter(item=>item!==id):[...cv.settings.manualBreaks,id]}})}
   />)}
  </section>
  {dialog==='new'&&<ControlDialog title={t('Añadir sección')} close={close} closeLabel={t('Cerrar')}>
   <div className="sectionChoices">{commonSections.map(kind=><button key={kind} onClick={()=>addSection(kind)}><Icon name="plus"/>{catalog[kind][lang]}</button>)}</div>
   <details className="inlineDisclosure"><summary>{t('Más tipos de sección')}</summary>
    <div className="sectionChoices">{kinds.filter(kind=>!commonSections.includes(kind)).map(kind=><button key={kind} onClick={()=>addSection(kind)}><Icon name="plus"/>{catalog[kind][lang]}</button>)}</div>
   </details>
  </ControlDialog>}
  {dialog==='document'&&<ControlDialog title={t('Ajustes del CV')} close={close} closeLabel={t('Cerrar')}>{settings}</ControlDialog>}
  {dialog==='ai'&&<ControlDialog title={t('Compartir con IA')} close={close} closeLabel={t('Cerrar')}><AiPanel key={cv.id} cv={cv} dirty={dirty}/></ControlDialog>}
  {dialog==='photo'&&<ControlDialog title={t('Fotografía')} close={close} closeLabel={t('Cerrar')}>{photo}</ControlDialog>}
  {dialog==='summary'&&<ControlDialog title={t('Visibilidad del perfil')} close={close} closeLabel={t('Cerrar')}>
   <VisibilityOptions value={cv.summaryVisibility??{enabled:true}} onChange={summaryVisibility=>patch({summaryVisibility})}/>
  </ControlDialog>}
  {dialog==='personal'&&<ControlDialog title={t('Más datos y privacidad')} close={close} closeLabel={t('Cerrar')}>
   <div className="formGrid">{optionalPersonal.map(personalInput)}</div>
   <details className="inlineDisclosure"><summary>{t('Nombre estructurado para XML Europass (opcional)')}</summary><div className="formGrid">
    {(['given','family'] as const).map(field=><FieldInput key={field} label={field==='given'?'Nombre(s)':'Apellido(s)'} value={personal.nameParts?.[field]??''}
     onChange={value=>{
      const nameParts={given:personal.nameParts?.given??'',family:personal.nameParts?.family??'',[field]:value};
      patchPersonal({nameParts,fullName:[nameParts.given.trim(),nameParts.family.trim()].filter(Boolean).join(' ')});
     }}/>)}
   </div></details>
   <details className="inlineDisclosure"><summary>{t('Privacidad de datos personales')}</summary>
    <p>{t('El nombre es obligatorio. Dirección, nacionalidad y permiso de trabajo nunca aparecen en ATS. Los datos ocultos permanecen en el proyecto privado.')}</p>
    {[...mainPersonal.slice(1),...optionalPersonal].map(field=>{
     const key=field as Exclude<PersonalField,'fullName'>;
     const rule=personal.fieldVisibility?.[key]??{enabled:true};
     const onlyVisual=optionalPersonal.includes(field);
     const setRule=(value:Visibility)=>patchPersonal({fieldVisibility:{...personal.fieldVisibility,[key]:value}});
     return <div className="visibilityRow" key={field}><span>{t(personalFields[field])}</span><div className="visibilityChoices">
      <label><input type="checkbox" checked={rule.enabled&&rule.visual!==false} onChange={event=>setRule({...rule,enabled:true,visual:event.target.checked,ats:rule.enabled?rule.ats:false})}/> Visual</label>
      <label><input type="checkbox" checked={!onlyVisual&&rule.enabled&&rule.ats!==false} disabled={onlyVisual} onChange={event=>setRule({...rule,enabled:true,ats:event.target.checked,visual:rule.enabled?rule.visual:false})}/> ATS</label>
     </div></div>;
    })}
   </details>
   <section className="linkedContacts"><h3>{t('Enlaces')}</h3>
    {personal.links.map(link=>{
     const update=(value:Partial<typeof link>)=>patchPersonal({links:personal.links.map(item=>item.id===link.id?{...item,...value}:item)});
     return <div className="linkedContact" key={link.id}><div className="formGrid">
      <FieldInput label="Etiqueta" value={link.label} onChange={label=>update({label})}/>
      <FieldInput label="URL" value={link.url} onChange={url=>update({url})}/>
     </div><div className="dialogActions">
      <VisibilityOptions value={{enabled:link.visible,visual:link.visual,ats:link.ats}}
       onChange={({enabled,visual,ats})=>update({visible:enabled,visual,ats})}/>
      <IconButton icon="trash" label={t('Quitar enlace')} className="danger" onClick={()=>patchPersonal({links:personal.links.filter(item=>item.id!==link.id)})}/>
     </div></div>;
    })}
    <div className="dialogActions">
     <button disabled={personal.links.length>=50} onClick={()=>patchPersonal({links:[...personal.links,{id:id(),label:'',url:'',visible:true}]})}><Icon name="plus"/>{t('Añadir enlace')}</button>
     <button disabled={personal.links.length>=50} onClick={()=>patchPersonal({links:[...personal.links,{id:id(),label:'GitHub',url:'',visible:true}]})}><Icon name="plus"/>{t('Añadir GitHub')}</button>
    </div>
   </section>
  </ControlDialog>}
 </div>;
}
