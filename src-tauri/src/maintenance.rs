//! Explicit, bounded maintenance operations. Export snapshots are independent of revisions.
use super::{Db,error,validate_id};
use rusqlite::{params,OptionalExtension,TransactionBehavior};
use tauri::State;
use std::{fs,io::Read,path::Path};
use sha2::{Digest,Sha256};
#[tauri::command]
pub(crate) fn prune_revisions(state:State<Db>,id:String,keep:usize)->Result<usize,String>{
 validate_id(&id)?;if !(1..=200).contains(&keep){return Err("Retención entre 1 y 200 revisiones".into());}
 let mut conn=state.0.lock().map_err(error)?;let tx=conn.transaction_with_behavior(TransactionBehavior::Immediate).map_err(error)?;
 let current:Option<i64>=tx.query_row("SELECT revision FROM documents WHERE id=?1 AND trashed=0",[&id],|r|r.get(0)).optional().map_err(error)?;
 let current=current.ok_or("CV no encontrado o en papelera")?;
 let count=tx.execute("DELETE FROM revisions WHERE document_id=?1 AND revision<>?2 AND revision NOT IN (SELECT revision FROM revisions WHERE document_id=?1 ORDER BY revision DESC LIMIT ?3)",params![id,current,keep as i64]).map_err(error)?;
 tx.commit().map_err(error)?;Ok(count)
}
fn verify(path:&Path,expected:&str)->Result<(),String>{
 let meta=fs::symlink_metadata(path).map_err(error)?;if !meta.file_type().is_file()||meta.len()>25*1024*1024{return Err("PDF o temporal no válido".into());}
 let mut file=fs::File::open(path).map_err(error)?;let mut data=Vec::new();file.by_ref().take(25*1024*1024+1).read_to_end(&mut data).map_err(error)?;
 if data.len()>25*1024*1024||!data.starts_with(b"%PDF-")||format!("{:x}",Sha256::digest(&data))!=expected{return Err("El archivo no coincide con su hash original. No se sobrescribirá.".into());}Ok(())
}
// Caller explicitly selects the original directory. Never creates directories or replaces a PDF.
pub(super) fn recover_export_files(state:State<Db>,id:String,folder:String)->Result<(),String>{
 validate_id(&id)?;if uuid::Uuid::parse_str(&id).map_err(error)?.to_string()!=id{return Err("Identificador de exportación inválido".into());}
 let conn=state.0.lock().map_err(error)?;
 let record:Option<(String,String,String,String)>=conn.query_row("SELECT folder,base,visual_hash,ats_hash FROM export_records WHERE id=?1 AND status!='complete'",[&id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).optional().map_err(error)?;
 let (original,base,visual,ats)=record.ok_or("Exportación no encontrada")?;
 if base.is_empty()||base.chars().count()>80||!base.chars().all(|c|c.is_alphanumeric()||matches!(c,'_'|'-'|' ')){return Err("Nombre base inválido".into());}
 let input=Path::new(&folder);if !input.is_absolute(){return Err("Carpeta inválida".into());}let dir=fs::canonicalize(input).map_err(error)?;if !dir.is_dir()||dir!=fs::canonicalize(original).map_err(error)?{return Err("Selecciona la carpeta original de esta exportación".into());}
 let targets=[(dir.join(format!("{base}_CV_Visual.pdf")),dir.join(format!(".cvstudio-{id}-v.tmp")),visual),(dir.join(format!("{base}_CV_ATS.pdf")),dir.join(format!(".cvstudio-{id}-a.tmp")),ats)];
 let mut missing=Vec::new();for (out,tmp,hash) in &targets{match fs::symlink_metadata(out){Ok(_)=>verify(out,hash)?,Err(e) if e.kind()==std::io::ErrorKind::NotFound=>{verify(tmp,hash)?;missing.push((out,tmp));},Err(e)=>return Err(error(e))}}
 for (out,tmp) in missing{fs::hard_link(tmp,out).map_err(|_|"No se pudo publicar un temporal; se conservan los archivos existentes y los temporales".to_string())?;}
 for (out,_,hash) in &targets{verify(out,hash)?;}
 conn.execute("UPDATE export_records SET status='complete' WHERE id=?1",[&id]).map_err(error)?;
 for (_,tmp,hash) in &targets{if verify(tmp,hash).is_ok(){let _=fs::remove_file(tmp);}}Ok(())
}
/// Explicit purge only; unknown legacy dates, drafts and interrupted exports are protected.
#[tauri::command]
pub(crate) fn prune_trash(state:State<Db>,days:i64)->Result<usize,String>{
 if !(7..=3650).contains(&days){return Err("Retención entre 7 y 3650 días".into());}
 let cutoff=(chrono::Utc::now()-chrono::Duration::days(days)).to_rfc3339_opts(chrono::SecondsFormat::Millis,true);
 let mut conn=state.0.lock().map_err(error)?;let tx=conn.transaction_with_behavior(TransactionBehavior::Immediate).map_err(error)?;
 let ids:Vec<String>={let mut q=tx.prepare("SELECT d.id FROM documents d JOIN trash_dates t ON t.document_id=d.id WHERE d.trashed=1 AND julianday(t.trashed_at)<=julianday(?1) AND NOT EXISTS(SELECT 1 FROM drafts WHERE document_id=d.id) AND NOT EXISTS(SELECT 1 FROM export_records WHERE document_id=d.id AND status!='complete')").map_err(error)?;let rows=q.query_map([cutoff],|r|r.get(0)).map_err(error)?;rows.collect::<Result<Vec<_>,_>>().map_err(error)?};
 for id in &ids{tx.execute("DELETE FROM export_records WHERE document_id=?1",[id]).map_err(error)?;tx.execute("DELETE FROM documents WHERE id=?1 AND trashed=1",[id]).map_err(error)?;}
 tx.commit().map_err(error)?;Ok(ids.len())
}

/// Verify existing outputs only, after explicitly selecting the original directory.
pub(super) fn verify_complete_export(state:State<Db>,id:String,folder:String)->Result<(),String>{
 validate_id(&id)?;if uuid::Uuid::parse_str(&id).map_err(error)?.to_string()!=id{return Err("Identificador de exportación inválido".into());}let conn=state.0.lock().map_err(error)?;
 let record:Option<(String,String,String,String)>=conn.query_row("SELECT folder,base,visual_hash,ats_hash FROM export_records WHERE id=?1 AND status!='complete'",[&id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).optional().map_err(error)?;
 let (original,base,visual,ats)=record.ok_or("Exportación no encontrada")?;
 if base.is_empty()||base.chars().count()>80||!base.chars().all(|c|c.is_alphanumeric()||matches!(c,'_'|'-'|' ')){return Err("Nombre base inválido".into());}
 let input=Path::new(&folder);if !input.is_absolute(){return Err("Carpeta inválida".into());}let dir=fs::canonicalize(input).map_err(error)?;if !dir.is_dir()||dir!=fs::canonicalize(original).map_err(error)?{return Err("Selecciona la carpeta original de esta exportación".into());}
 for (suffix,hash) in [("Visual",&visual),("ATS",&ats)]{verify(&dir.join(format!("{base}_CV_{suffix}.pdf")),hash)?;}
 conn.execute("UPDATE export_records SET status='complete' WHERE id=?1",[&id]).map_err(error)?;
 for (suffix,hash) in [("v",visual),("a",ats)]{let tmp=dir.join(format!(".cvstudio-{id}-{suffix}.tmp"));if verify(&tmp,&hash).is_ok(){let _=fs::remove_file(tmp);}}Ok(())
}
