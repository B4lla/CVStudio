//! Family changes are atomic with revision history; no draft is silently overwritten.
use super::{Db,error,parse,validate_id,validate_document,save_in_tx};
use rusqlite::{Connection,OptionalExtension,TransactionBehavior};
use serde_json::{Value,json};
use tauri::State;
fn current(conn:&Connection,id:&str)->Result<Value,String>{validate_id(id)?;let raw:Option<String>=conn.query_row("SELECT body FROM documents WHERE id=?1 AND trashed=0",[id],|r|r.get(0)).optional().map_err(error)?;parse(raw.ok_or("CV no encontrado o en papelera")?)}
fn no_draft(conn:&Connection,id:&str)->Result<(),String>{if conn.query_row("SELECT EXISTS(SELECT 1 FROM drafts WHERE document_id=?1)",[id],|r|r.get::<_,bool>(0)).map_err(error)?{return Err("Recupera o descarta primero el borrador pendiente".into());}Ok(())}
fn primaries(conn:&Connection,family:&str,except:&str)->Result<Vec<(Value,bool)>,String>{let mut stmt=conn.prepare("SELECT body,trashed FROM documents WHERE id<>?1 AND json_extract(body,'$.family.id')=?2 AND json_extract(body,'$.family.primary')=1").map_err(error)?;let rows=stmt.query_map([except,family],|r|Ok((r.get::<_,String>(0)?,r.get::<_,bool>(1)?))).map_err(error)?;rows.map(|r|{let (raw,trash)=r.map_err(error)?;Ok((parse(raw)?,trash))}).collect()}
pub(super) fn check_primary(conn:&Connection,doc:&Value)->Result<(),String>{if doc["family"]["primary"].as_bool()==Some(true){let family=doc["family"]["id"].as_str().ok_or("Grupo inválido")?;let id=doc["id"].as_str().ok_or("CV inválido")?;if !primaries(conn,family,id)?.is_empty(){return Err("Ya existe un CV principal en el grupo. Usa la acción de la biblioteca.".into());}}Ok(())}
#[tauri::command]
pub(crate) fn create_related_version(state:State<Db>,source_id:String,expected:i64,child:Value)->Result<Value,String>{
 let (child_id,rev)=validate_document(&child)?;if rev!=0||child_id==source_id||child["family"]["primary"]!=false{return Err("Versión nueva inválida".into());}let group=child["family"]["id"].as_str().ok_or("Grupo inválido")?;validate_id(group)?;
 let mut conn=state.0.lock().map_err(error)?;let tx=conn.transaction_with_behavior(TransactionBehavior::Immediate).map_err(error)?;let mut parent=current(&tx,&source_id)?;if parent["revision"].as_i64()!=Some(expected){return Err("Conflicto de revisión".into());}no_draft(&tx,&source_id)?;no_draft(&tx,child_id)?;
 if let Some(existing)=parent["family"]["id"].as_str(){if existing!=group{return Err("Grupo de versiones incoherente".into());}}else{if tx.query_row("SELECT EXISTS(SELECT 1 FROM documents WHERE json_extract(body,'$.family.id')=?1)",[group],|r|r.get::<_,bool>(0)).map_err(error)?{return Err("Grupo ya existente".into());}parent["family"]=json!({"id":group,"target":"","primary":true});save_in_tx(&tx,parent)?;}
 let saved=save_in_tx(&tx,child)?;tx.commit().map_err(error)?;Ok(saved)
}
#[tauri::command]
pub(crate) fn promote_primary(state:State<Db>,id:String,expected:i64)->Result<(),String>{let mut conn=state.0.lock().map_err(error)?;let tx=conn.transaction_with_behavior(TransactionBehavior::Immediate).map_err(error)?;let mut doc=current(&tx,&id)?;if doc["revision"].as_i64()!=Some(expected){return Err("Conflicto de revisión".into());}no_draft(&tx,&id)?;let group=doc["family"]["id"].as_str().ok_or("CV sin grupo")?.to_owned();let others=primaries(&tx,&group,&id)?;
 for (mut other,trashed) in others{if trashed{return Err("Restaura o elimina el principal que está en la papelera antes de cambiarlo".into());}no_draft(&tx,other["id"].as_str().ok_or("CV inválido")?)?;other["family"]["primary"]=false.into();save_in_tx(&tx,other)?;}
 if doc["family"]["primary"]!=true{doc["family"]["primary"]=true.into();save_in_tx(&tx,doc)?;}tx.commit().map_err(error)?;Ok(())}
