//! Native selection at point of use; no arbitrary destination path from IPC.
use super::{Db,error};
use serde_json::Value;
use tauri::{AppHandle,Manager};
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub(crate) async fn write_ai_context(app: AppHandle, bytes: Vec<u8>) -> Result<Option<Value>, String> {
    super::mcp::validate_snapshot(&bytes).map_err(str::to_owned)?;
    let command = std::env::current_exe().map_err(error)?;
    let command = command.to_str().ok_or("Ruta del ejecutable no representable")?;
    let Some(path) = app.dialog().file()
        .set_title("Guardar contexto para IA / Save AI context")
        .set_file_name("cv-ia.cvai")
        .add_filter("CV Studio AI", &["cvai"])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let path = path.into_path().map_err(error)?;
    super::mcp::validate_path(&path).map_err(str::to_owned)?;
    let path = path.to_str().ok_or("Ruta de contexto no representable")?;
    super::write_new_file(path, &bytes, "cvai")?;
    Ok(Some(serde_json::json!({"command":command,"args":["--mcp",path]})))
}
fn folder(app:&AppHandle,title:&str)->Result<Option<String>,String>{
 app.dialog().file().set_title(title).blocking_pick_folder().map(|p|p.into_path().map_err(error).and_then(|p|p.into_os_string().into_string().map_err(|_|"Ruta no representable".into()))).transpose()
}
#[tauri::command]
pub(crate) async fn export_pair(app:AppHandle,base:String,visual:Vec<u8>,ats:Vec<u8>,snapshot:Value)->Result<bool,String>{
 let Some(dir)=folder(&app,"Carpeta para ambos PDF / Export folder")? else{return Ok(false)};
 super::export_pair(app.state::<Db>(),dir,base,visual,ats,snapshot)?;Ok(true)
}
#[tauri::command]
pub(crate) async fn backup_library(app:AppHandle)->Result<Option<String>,String>{
 let Some(dir)=folder(&app,"Carpeta de copia / Backup folder")? else{return Ok(None)};
 super::backup_library(app.state::<Db>(),dir).map(Some)
}
#[tauri::command]
pub(crate) async fn backup_zip(app:AppHandle)->Result<Option<String>,String>{
 let Some(dir)=folder(&app,"Carpeta de copia ZIP / ZIP backup folder")? else{return Ok(None)};
 super::backups::export_zip(&app,&dir).map(Some)
}
#[tauri::command]
pub(crate) async fn reconcile_export(app:AppHandle,id:String)->Result<bool,String>{
 let Some(dir)=folder(&app,"Carpeta original / Original export folder")? else{return Ok(false)};
 super::reconcile_export(app.state::<Db>(),id,dir)?;Ok(true)
}
#[tauri::command]
pub(crate) async fn recover_export_files(app:AppHandle,id:String)->Result<bool,String>{
 let Some(dir)=folder(&app,"Carpeta original / Original export folder")? else{return Ok(false)};
 super::maintenance::recover_export_files(app.state::<Db>(),id,dir)?;Ok(true)
}
#[tauri::command]
pub(crate) async fn write_project(app:AppHandle,name:String,bytes:Vec<u8>)->Result<bool,String>{
 if name.len()>300||!name.ends_with(".cv")||!name[..name.len()-3].chars().all(|c|c.is_alphanumeric()||matches!(c,'_'|'-'|' ')){return Err("Nombre de proyecto inválido".into());}
 let Some(path)=app.dialog().file().set_title("Guardar proyecto / Save project").set_file_name(name).add_filter("CV Studio",&["cv"]).blocking_save_file() else{return Ok(false)};
 let path=path.into_path().map_err(error)?.into_os_string().into_string().map_err(|_|"Ruta no representable".to_string())?;
 super::write_project(path,bytes)?;Ok(true)
}
#[tauri::command]
pub(crate) async fn write_europass(app:AppHandle,name:String,bytes:Vec<u8>)->Result<bool,String>{
 let Some(base)=name.strip_suffix(".pdf") else{return Err("Nombre PDF inválido".into())};
 if base.is_empty()||base.chars().count()>100||!base.chars().all(|c|c.is_alphanumeric()||matches!(c,'_'|'-'|' ')){
  return Err("Nombre PDF inválido".into());
 }
 if bytes.len()>25*1024*1024||!bytes.starts_with(b"%PDF-"){return Err("PDF inválido o demasiado grande".into());}
 let Some(path)=app.dialog().file().set_title("Guardar Europass / Save Europass").set_file_name(name).add_filter("PDF",&["pdf"]).blocking_save_file() else{return Ok(false)};
 let path=path.into_path().map_err(error)?.into_os_string().into_string().map_err(|_|"Ruta no representable".to_string())?;
 super::write_new_file(&path,&bytes,"pdf")?;Ok(true)
}
