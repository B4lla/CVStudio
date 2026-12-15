#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use serde_json::Value;
use std::sync::Mutex;
use tauri::{Manager, State};
mod backups;
mod validation;
mod maintenance;
mod families;
mod file_dialogs;
mod mcp;
mod mcp_edit;
mod mcp_create;

fn run_mcp_from_args() {
    let mut args = std::env::args_os().skip(1);
    let mode = args.next();
    let live = mode.as_deref() == Some(std::ffi::OsStr::new("--mcp-edit"));
    if !live && mode.as_deref() != Some(std::ffi::OsStr::new("--mcp")) {
        return;
    }
    let path = match (args.next(), args.next()) {
        (Some(path), None) => path,
        _ => {
            eprintln!("Usage: cv-studio --mcp <context path> or --mcp-edit <connection path>");
            std::process::exit(2);
        }
    };
    if let Err(error) = mcp::serve(std::path::Path::new(&path), live) {
        eprintln!("{error}");
        std::process::exit(1);
    }
    std::process::exit(0);
}

struct Db(Mutex<Connection>);
#[derive(Serialize)] #[serde(rename_all="camelCase")]
struct Row { document: Value, trashed: bool, trashed_at: Option<String> }
#[derive(Serialize)] #[serde(rename_all="camelCase")]
struct Revision { revision: i64, document: Value, created_at: String }
fn error(_:impl std::fmt::Display)->String {"Error de almacenamiento local".into()}
fn validate_id(id:&str)->Result<(),String>{uuid::Uuid::parse_str(id).map(|_|()).map_err(|_|"Identificador inválido".into())}
fn parse(raw:String)->Result<Value,String>{serde_json::from_str(&raw).map_err(error)}
const MIGRATIONS: [&str; 6] = [
    include_str!("../migrations/001.sql"),
    include_str!("../migrations/002.sql"),
    include_str!("../migrations/003.sql"),
    include_str!("../migrations/004.sql"),
    include_str!("../migrations/005.sql"),
    include_str!("../migrations/006.sql"),
];
fn init(conn:&mut Connection)->Result<(),String>{
 conn.execute_batch("PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;").map_err(error)?;
 let version:usize=conn.query_row("PRAGMA user_version",[],|r|r.get(0)).map_err(error)?;
 if version>MIGRATIONS.len(){return Err("Base de datos de una versión posterior".into());}
 for migration in &MIGRATIONS[version..]{let tx=conn.transaction().map_err(error)?;tx.execute_batch(migration).map_err(error)?;tx.commit().map_err(error)?;}
 Ok(())
}
fn validate_document(document:&Value)->Result<(&str,i64),String>{
 let id=document["id"].as_str().ok_or("Falta identificador")?;validate_id(id)?;
 let revision=document["revision"].as_i64().filter(|n|*n>=0&&*n<i64::MAX).ok_or("Revisión inválida")?;
 if document["schemaVersion"].as_u64()!=Some(1)||document["displayName"].as_str().filter(|s|!s.trim().is_empty()&&s.chars().count()<=200).is_none()||!document["personal"].is_object()||!document["sections"].is_array()||document.to_string().len()>10*1024*1024{return Err("Documento inválido o demasiado grande".into());}
 validation::validate_shape(document)?;
 Ok((id,revision))
}
#[tauri::command]
fn put_draft(state:State<Db>,document:Value)->Result<(),String>{let (id,rev)=validate_document(&document)?;let mut conn=state.0.lock().map_err(error)?;let tx=conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(error)?;let current:Option<(i64,bool)>=tx.query_row("SELECT revision,trashed FROM documents WHERE id=?1",[id],|r|Ok((r.get(0)?,r.get(1)?))).optional().map_err(error)?;if current.map(|x|x.0).unwrap_or(0)!=rev||current.is_some_and(|x|x.1){return Err("Conflicto de revisión del borrador".into());}tx.execute("INSERT INTO drafts(document_id,base_revision,body,updated_at) VALUES(?1,?2,?3,?4) ON CONFLICT(document_id) DO UPDATE SET base_revision=excluded.base_revision,body=excluded.body,updated_at=excluded.updated_at",params![id,rev,document.to_string(),chrono::Utc::now().to_rfc3339()]).map_err(error)?;tx.commit().map_err(error)}
#[tauri::command]
fn list_drafts(state:State<Db>)->Result<Vec<Value>,String>{let conn=state.0.lock().map_err(error)?;let mut q=conn.prepare("SELECT body FROM drafts ORDER BY updated_at DESC").map_err(error)?;let rows=q.query_map([],|r|r.get::<_,String>(0)).map_err(error)?;rows.map(|r|parse(r.map_err(error)?)).collect()}
#[tauri::command]
fn drop_draft(state:State<Db>,id:String)->Result<(),String>{validate_id(&id)?;let conn=state.0.lock().map_err(error)?;conn.execute("DELETE FROM drafts WHERE document_id=?1",[id]).map_err(error)?;Ok(())}
#[tauri::command]
fn find_export(state:State<Db>,hash:String)->Result<Option<Value>,String>{if hash.len()!=64||!hash.bytes().all(|b|b.is_ascii_hexdigit()){return Err("Hash inválido".into());}let conn=state.0.lock().map_err(error)?;let raw:Option<String>=conn.query_row("SELECT snapshot FROM export_records WHERE status='complete' AND (visual_hash=?1 OR ats_hash=?1) ORDER BY created_at DESC LIMIT 1",[hash],|r|r.get(0)).optional().map_err(error)?;raw.map(parse).transpose()}
#[derive(Serialize)] #[serde(rename_all="camelCase")]
struct ExportIssue {id:String,folder:String,base:String,status:String}
#[tauri::command]
fn list_export_issues(state:State<Db>)->Result<Vec<ExportIssue>,String>{let conn=state.0.lock().map_err(error)?;let mut q=conn.prepare("SELECT id,folder,base,status FROM export_records WHERE status!='complete' ORDER BY created_at DESC").map_err(error)?;let rows=q.query_map([],|r|Ok(ExportIssue{id:r.get(0)?,folder:r.get(1)?,base:r.get(2)?,status:r.get(3)?})).map_err(error)?;rows.collect::<Result<Vec<_>,_>>().map_err(error)}
#[tauri::command]
fn dismiss_export_issue(state:State<Db>,id:String)->Result<(),String>{validate_id(&id)?;let conn=state.0.lock().map_err(error)?;conn.execute("DELETE FROM export_records WHERE id=?1 AND status!='complete'",[id]).map_err(error)?;Ok(())}
#[tauri::command]
fn list_cvs(state:State<Db>)->Result<Vec<Row>,String>{let conn=state.0.lock().map_err(error)?;let mut q=conn.prepare("SELECT d.body,d.trashed,t.trashed_at FROM documents d LEFT JOIN trash_dates t ON t.document_id=d.id ORDER BY d.updated_at DESC").map_err(error)?;let rows=q.query_map([],|r|Ok((r.get::<_,String>(0)?,r.get::<_,bool>(1)?,r.get::<_,Option<String>>(2)?))).map_err(error)?;rows.map(|r|{let (body,trashed,trashed_at)=r.map_err(error)?;Ok(Row{document:parse(body)?,trashed,trashed_at})}).collect()}
#[tauri::command]
fn save_cv(state:State<Db>,document:Value)->Result<Value,String>{let mut conn=state.0.lock().map_err(error)?;let tx=conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(error)?;let saved=save_in_tx(&tx,document)?;tx.commit().map_err(error)?;Ok(saved)}
// Stable, non-sensitive save stages. MCP maps these to actionable errors without
// exposing database paths, SQL parameters or CV contents.
#[derive(Debug)]
enum SaveFailure {
    InvalidDocument, Family, ReadRevision, Conflict, HistoryConflict,
    WriteDocument, WriteHistory, ClearDraft,
}
impl SaveFailure {
    fn ui_message(&self) -> &'static str {
        match self {
            Self::InvalidDocument => "Documento inválido o demasiado grande",
            Self::Family => "No se pudo validar el grupo de versiones del CV",
            Self::Conflict => "Conflicto de revisión; vuelve a abrir el CV",
            Self::HistoryConflict => "El historial ya contiene la siguiente revisión; recupera el CV desde una copia válida",
            _ => "Error de almacenamiento local",
        }
    }
    fn mcp_message(&self) -> &'static str {
        match self {
            Self::InvalidDocument => "INVALID_DOCUMENT: proposed CV exceeds schema or size limits; check field types, dates, and collection lengths",
            Self::Family => "FAMILY_CONFLICT: could not validate the CV version family; check the library in CV Studio",
            Self::ReadRevision => "STORAGE_READ: could not read the saved revision",
            Self::Conflict => "REVISION_CONFLICT: reopen the CV and call cv_index before retrying",
            Self::HistoryConflict => "HISTORY_CONFLICT: the next revision already exists; recover the CV from a valid backup or duplicate it in CV Studio",
            Self::WriteDocument => "STORAGE_DOCUMENT: could not write the CV; check free disk space and database write access",
            Self::WriteHistory => "STORAGE_HISTORY: could not record the revision; no changes were saved",
            Self::ClearDraft => "STORAGE_DRAFT: could not clear the saved draft; no changes were saved",
        }
    }
}
fn save_in_tx(tx:&rusqlite::Transaction<'_>,document:Value)->Result<Value,String>{
    save_in_tx_detailed(tx,document).map_err(|e|e.ui_message().to_owned())
}
fn save_in_tx_detailed(tx:&rusqlite::Transaction<'_>,mut document:Value)->Result<Value,SaveFailure>{
    let (id,expected)=validate_document(&document).map_err(|_|SaveFailure::InvalidDocument)?;
    let id=id.to_owned();
    families::check_primary(tx,&document).map_err(|_|SaveFailure::Family)?;
    let current:Option<(i64,bool)>=tx.query_row("SELECT revision,trashed FROM documents WHERE id=?1",[&id],|r|Ok((r.get(0)?,r.get(1)?))).optional().map_err(|_|SaveFailure::ReadRevision)?;
    if current.map(|x|x.0).unwrap_or(0)!=expected||current.is_some_and(|x|x.1){return Err(SaveFailure::Conflict);}
    let rev=expected.checked_add(1).ok_or(SaveFailure::InvalidDocument)?;
    let history_exists:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM revisions WHERE document_id=?1 AND revision=?2)",params![id,rev],|r|r.get(0)).map_err(|_|SaveFailure::ReadRevision)?;
    if history_exists{return Err(SaveFailure::HistoryConflict);}
    let now=chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis,true);
    document["revision"]=rev.into();
    document["updatedAt"]=now.clone().into();
    validate_document(&document).map_err(|_|SaveFailure::InvalidDocument)?;
    let body=document.to_string();
    tx.execute("INSERT INTO documents(id,revision,body,updated_at) VALUES(?1,?2,?3,?4) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,body=excluded.body,updated_at=excluded.updated_at",params![id,rev,body,now]).map_err(|_|SaveFailure::WriteDocument)?;
    tx.execute("INSERT INTO revisions(document_id,revision,body,created_at) VALUES(?1,?2,?3,?4)",params![id,rev,body,now]).map_err(|_|SaveFailure::WriteHistory)?;
    tx.execute("DELETE FROM drafts WHERE document_id=?1 AND base_revision<=?2",params![id,expected]).map_err(|_|SaveFailure::ClearDraft)?;
    Ok(document)
}
#[tauri::command]
fn set_trash(state:State<Db>,id:String,trashed:bool)->Result<(),String>{validate_id(&id)?;let mut conn=state.0.lock().map_err(error)?;let tx=conn.transaction().map_err(error)?;if tx.execute("UPDATE documents SET trashed=?1 WHERE id=?2",params![trashed,id]).map_err(error)?!=1{return Err("CV no encontrado".into());}if trashed{tx.execute("DELETE FROM mcp_edit_grants WHERE document_id=?1",[&id]).map_err(error)?;tx.execute("INSERT OR IGNORE INTO trash_dates(document_id,trashed_at) VALUES(?1,?2)",params![id,chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis,true)]).map_err(error)?;}else{tx.execute("DELETE FROM trash_dates WHERE document_id=?1",[&id]).map_err(error)?;}tx.commit().map_err(error)?;Ok(())}
#[tauri::command]
fn purge_cv(state:State<Db>,id:String)->Result<(),String>{validate_id(&id)?;let mut conn=state.0.lock().map_err(error)?;let tx=conn.transaction().map_err(error)?;if tx.execute("DELETE FROM documents WHERE id=?1 AND trashed=1",[&id]).map_err(error)?!=1{return Err("Solo se permite eliminar desde papelera".into());}tx.execute("DELETE FROM drafts WHERE document_id=?1",[&id]).map_err(error)?;tx.execute("DELETE FROM export_records WHERE document_id=?1",[&id]).map_err(error)?;tx.commit().map_err(error)?;Ok(())}
#[tauri::command]
fn list_revisions(state:State<Db>,id:String)->Result<Vec<Revision>,String>{validate_id(&id)?;let conn=state.0.lock().map_err(error)?;let mut q=conn.prepare("SELECT revision,body,created_at FROM revisions WHERE document_id=?1 ORDER BY revision DESC").map_err(error)?;let rows=q.query_map([id],|r|Ok((r.get::<_,i64>(0)?,r.get::<_,String>(1)?,r.get::<_,String>(2)?))).map_err(error)?;rows.map(|r|{let (revision,body,created_at)=r.map_err(error)?;Ok(Revision{revision,document:parse(body)?,created_at})}).collect()}
fn export_pair(state:State<Db>,folder:String,base:String,visual:Vec<u8>,ats:Vec<u8>,snapshot:Value)->Result<(),String>{
    use sha2::{Digest,Sha256};
    let (document_id,_)=validate_document(&snapshot)?;
    use std::{fs::{self,OpenOptions},io::Write,path::Path};
    if base.is_empty()||base.chars().count()>80||!base.chars().all(|c|c.is_alphanumeric()||matches!(c,'_'|'-'|' ')){return Err("Nombre base inválido".into());}
    for bytes in [&visual,&ats]{if bytes.len()>25*1024*1024||!bytes.starts_with(b"%PDF-"){return Err("PDF inválido o demasiado grande".into());}}
    let input=Path::new(&folder);if !input.is_absolute(){return Err("Carpeta inválida".into());}let dir=fs::canonicalize(input).map_err(error)?;if !dir.is_dir(){return Err("Carpeta inválida".into());}
    let out_v=dir.join(format!("{base}_CV_Visual.pdf"));let out_a=dir.join(format!("{base}_CV_ATS.pdf"));if out_v.exists()||out_a.exists(){return Err("Ya existe uno de los PDF. Selecciona otra carpeta".into());}
    let nonce=uuid::Uuid::new_v4();let record_id=nonce.to_string();
    let conn=state.0.lock().map_err(error)?;conn.execute("INSERT INTO export_records(id,document_id,snapshot,visual_hash,ats_hash,folder,base,status,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,'pending',?8)",params![record_id,document_id,snapshot.to_string(),format!("{:x}",Sha256::digest(&visual)),format!("{:x}",Sha256::digest(&ats)),dir.to_string_lossy(),base,chrono::Utc::now().to_rfc3339()]).map_err(error)?;
    let tmp_v=dir.join(format!(".cvstudio-{nonce}-v.tmp"));let tmp_a=dir.join(format!(".cvstudio-{nonce}-a.tmp"));
    let stage=|p:&Path,bytes:&[u8]|->std::io::Result<()>{let mut f=OpenOptions::new().create_new(true).write(true).open(p)?;let result=f.write_all(bytes).and_then(|_|f.sync_all());drop(f);if result.is_err(){let _=fs::remove_file(p);}result};
    let prepared=stage(&tmp_v,&visual).and_then(|_|{let result=stage(&tmp_a,&ats);if result.is_err(){let _=fs::remove_file(&tmp_v);}result});
    if prepared.is_err(){let _=conn.execute("UPDATE export_records SET status='failed' WHERE id=?1",[&record_id]);return Err("No se pudieron preparar ambos PDF; consulta el registro de exportaciones".into());}
    // hard_link is atomic no-clobber per file. A filesystem without hard links is rejected.
    let result=fs::hard_link(&tmp_v,&out_v).and_then(|_|fs::hard_link(&tmp_a,&out_a));
    conn.execute("UPDATE export_records SET status=?1 WHERE id=?2",params![if result.is_ok(){"complete"}else{"failed"},record_id]).map_err(error)?;
    if result.is_ok(){let _=fs::remove_file(&tmp_v);let _=fs::remove_file(&tmp_a);Ok(())}else{Err("Publicación incompleta. Se conservan los PDF existentes y los temporales para recuperar la exportación.".into())}
}
// Consistent SQLite snapshot including WAL-visible changes, drafts and export records.
fn backup_library(state:State<Db>,folder:String)->Result<String,String>{
 use std::{fs,path::Path};
 let input=Path::new(&folder);if !input.is_absolute(){return Err("Carpeta inválida".into());}
 let dir=fs::canonicalize(input).map_err(error)?;if !dir.is_dir(){return Err("Carpeta inválida".into());}
 let conn=state.0.lock().map_err(error)?;
 backups::snapshot(&conn,&dir,"backup").map(|p|p.to_string_lossy().into_owned())
}
fn reconcile_export(state:State<Db>,id:String,folder:String)->Result<(),String>{maintenance::verify_complete_export(state,id,folder)}
fn write_project(path:String,bytes:Vec<u8>)->Result<(),String>{
 if bytes.len()>10*1024*1024{return Err("Proyecto demasiado grande".into());}
 let env:Value=serde_json::from_slice(&bytes).map_err(error)?;
 if env["format"]!="cvstudio"||env["schemaVersion"]!=1||env["scope"]!="full-project"{return Err("Proyecto inválido".into());}validate_document(&env["document"])?;
 write_new_file(&path,&bytes,"cv")
}
fn write_new_file(path:&str,bytes:&[u8],extension:&str)->Result<(),String>{
 use std::{fs::{self,OpenOptions},io::Write,path::Path};
 let path=Path::new(path);
 if !path.is_absolute()||!path.extension().and_then(|s|s.to_str()).is_some_and(|s|s.eq_ignore_ascii_case(extension)){return Err(format!("Ruta .{extension} inválida"));}
 let dir=fs::canonicalize(path.parent().ok_or("Carpeta inválida")?).map_err(error)?;
 let target=dir.join(path.file_name().ok_or("Nombre de archivo inválido")?);
 let temp=dir.join(format!(".cvstudio-{}.tmp",uuid::Uuid::new_v4()));
 let mut file=OpenOptions::new().create_new(true).write(true).open(&temp).map_err(error)?;
 let prepared=file.write_all(bytes).and_then(|_|file.sync_all());drop(file);
 let result=prepared.and_then(|_|fs::hard_link(&temp,&target));let _=fs::remove_file(&temp);
 result.map_err(|_|"No se pudo guardar el archivo. Comprueba el espacio, si ya existe y si la carpeta admite enlaces duros.".into())
}
#[tauri::command]
fn get_profile(state:State<Db>)->Result<Option<Value>,String>{let conn=state.0.lock().map_err(error)?;let raw:Option<String>=conn.query_row("SELECT body FROM profiles WHERE slot=1",[],|r|r.get(0)).optional().map_err(error)?;raw.map(parse).transpose()}
#[tauri::command]
fn set_profile(state:State<Db>,document:Option<Value>)->Result<(),String>{let conn=state.0.lock().map_err(error)?;match document{Some(d)=>{let (_,rev)=validate_document(&d)?;if rev!=0{return Err("El perfil debe ser una copia independiente".into());}conn.execute("INSERT INTO profiles(slot,body,updated_at) VALUES(1,?1,?2) ON CONFLICT(slot) DO UPDATE SET body=excluded.body,updated_at=excluded.updated_at",params![d.to_string(),chrono::Utc::now().to_rfc3339()]).map_err(error)?;},None=>{conn.execute("DELETE FROM profiles WHERE slot=1",[]).map_err(error)?;}}Ok(())}
fn main(){run_mcp_from_args();tauri::Builder::default().plugin(tauri_plugin_single_instance::init(|app,_,_|{if let Some(window)=app.get_webview_window("main"){let _=window.unminimize();let _=window.set_focus();}})).plugin(tauri_plugin_dialog::init()).setup(|app|{let dir=app.path().app_data_dir()?;std::fs::create_dir_all(&dir)?;let mut conn=Connection::open(dir.join("cvstudio.sqlite3"))?;init(&mut conn).map_err(std::io::Error::other)?;app.manage(Db(Mutex::new(conn)));Ok(())}).invoke_handler(tauri::generate_handler![list_cvs,save_cv,set_trash,purge_cv,list_revisions,file_dialogs::export_pair,put_draft,list_drafts,drop_draft,find_export,list_export_issues,dismiss_export_issue,file_dialogs::backup_library,file_dialogs::reconcile_export,file_dialogs::write_project,file_dialogs::write_europass,file_dialogs::write_ai_context,mcp_edit::start_edit,mcp_edit::edit_connection,mcp_edit::stop_edit,mcp_edit::read_cv_update,file_dialogs::backup_zip,get_profile,set_profile,backups::restore_library,backups::restore_managed_backup,backups::restore_external_backup,backups::managed_backup,backups::scheduled_backup,backups::prune_scheduled_backups,backups::list_managed_backups,backups::prune_managed_backups,maintenance::prune_revisions,file_dialogs::recover_export_files,maintenance::prune_trash, families::create_related_version,families::promote_primary]).run(tauri::generate_context!()).expect("No se pudo iniciar CV Studio");}
