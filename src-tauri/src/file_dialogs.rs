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
 let mut path=path.into_path().map_err(error)?;
 if path.extension().is_none(){path.set_extension("pdf");}
 write_europass_file(&path,&bytes)?;Ok(true)
}

// Preserve no-overwrite semantics even on FAT/exFAT/network folders which do
// not support hard links. Prefer atomic publication where the FS supports it.
fn write_europass_file(path:&std::path::Path,bytes:&[u8])->Result<(),String>{
 use std::{fs::{self,OpenOptions},io::{self,Write}};
 if !path.is_absolute()||!path.extension().and_then(|s|s.to_str()).is_some_and(|s|s.eq_ignore_ascii_case("pdf")){
  return Err("Selecciona una ruta de archivo .pdf válida".into());
 }
 if bytes.len()>25*1024*1024||!bytes.starts_with(b"%PDF-"){return Err("PDF inválido o demasiado grande".into());}
 let dir=fs::canonicalize(path.parent().ok_or("Carpeta inválida")?).map_err(|e|format!("No se puede acceder a la carpeta: {e}"))?;
 let target=dir.join(path.file_name().ok_or("Nombre de archivo inválido")?);
 let temp=dir.join(format!(".cvstudio-{}.tmp",uuid::Uuid::new_v4()));
 let mut file=OpenOptions::new().create_new(true).write(true).open(&temp).map_err(|e|format!("No se puede crear el PDF temporal: {e}"))?;
 let prepared=file.write_all(bytes).and_then(|_|file.sync_all());drop(file);
 let result=prepared.and_then(|_|publish_pdf(&temp,&target,bytes,|source,destination|fs::hard_link(source,destination)));
 let _=fs::remove_file(&temp);
 result.map_err(|e|if e.kind()==io::ErrorKind::AlreadyExists{
  "Ya existe un PDF con ese nombre. Elige otro nombre para no sobrescribirlo.".into()
 }else{format!("No se pudo guardar Europass: {e}")})
}

fn publish_pdf(temp:&std::path::Path,target:&std::path::Path,bytes:&[u8],link:impl FnOnce(&std::path::Path,&std::path::Path)->std::io::Result<()>)->std::io::Result<()>{
 use std::{fs::{self,OpenOptions},io::{self,Write}};
 match link(temp,target){
  Ok(())=>return Ok(()),
  Err(e) if e.kind()==io::ErrorKind::AlreadyExists=>return Err(e),
  Err(_)=>{}
 }
 // create_new never replaces an existing path, including a symlink.
 let mut destination=OpenOptions::new().write(true).create_new(true).open(target)?;
 let result=destination.write_all(bytes).and_then(|_|destination.sync_all());drop(destination);
 if result.is_err(){let _=fs::remove_file(target);}
 result
}

#[cfg(test)]
mod europass_file_tests{
 use super::*;
 use std::{fs,io};
 #[test]
 fn export_without_hard_links_and_no_overwrite(){
  let dir=std::env::temp_dir().join(format!("cvstudio-euro-{}",uuid::Uuid::new_v4()));
  fs::create_dir(&dir).unwrap();
  let temp=dir.join("tmp");let target=dir.join("CV.pdf");let data=b"%PDF-1.7\\nexample";
  fs::write(&temp,data).unwrap();
  let unsupported=|_:&std::path::Path,_:&std::path::Path|Err(io::Error::from(io::ErrorKind::Unsupported));
  publish_pdf(&temp,&target,data,unsupported).unwrap();
  assert_eq!(fs::read(&target).unwrap(),data);
  assert_eq!(publish_pdf(&temp,&target,b"replacement",unsupported).unwrap_err().kind(),io::ErrorKind::AlreadyExists);
  assert_eq!(fs::read(&target).unwrap(),data);
  fs::remove_dir_all(&dir).unwrap();
 }
 #[test]
 fn export_validates_extension_and_refuses_existing_file(){
  let dir=std::env::temp_dir().join(format!("cvstudio-euro-{}",uuid::Uuid::new_v4()));fs::create_dir(&dir).unwrap();
  let target=dir.join("CV.pdf");let data=b"%PDF-1.7\\nexample";
  assert!(write_europass_file(&dir.join("CV.txt"),data).is_err());
  assert!(write_europass_file(&target,b"invalid").is_err());
  write_europass_file(&target,data).unwrap();
  assert!(write_europass_file(&target,b"%PDF-other").is_err());
  assert_eq!(fs::read(&target).unwrap(),data);
  fs::remove_dir_all(&dir).unwrap();
 }
}
