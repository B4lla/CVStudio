//! Restore only CV Studio's known physical schema, with a pre-restore safety snapshot.
use super::{Db,MIGRATIONS,error,validate_document};
use rusqlite::{Connection,OpenFlags,TransactionBehavior};
use serde::Serialize;
use serde_json::Value;
use std::{fs,io::{Read,Write},path::{Path,PathBuf}};
use tauri::{AppHandle,Manager,State};
const MAX_RESTORE:usize=32*1024*1024;
const MAX_MANAGED_RESTORE:u64=512*1024*1024;
const COPY_TABLES:[(&str,&str);6]=[
 ("documents","id,revision,body,updated_at,trashed"),("revisions","document_id,revision,body,created_at"),
 ("drafts","document_id,base_revision,body,updated_at"),("export_records","id,document_id,snapshot,visual_hash,ats_hash,folder,base,status,created_at"),
 ("profiles","slot,body,updated_at"),("trash_dates","document_id,trashed_at")];
fn managed_dir(app:&AppHandle)->Result<PathBuf,String>{let dir=app.path().app_data_dir().map_err(error)?.join("backups");fs::create_dir_all(&dir).map_err(error)?;if fs::symlink_metadata(&dir).map_err(error)?.file_type().is_symlink(){return Err("Directorio de backups no válido".into());}Ok(dir)}
pub(super) fn snapshot(conn:&Connection,dir:&Path,prefix:&str)->Result<PathBuf,String>{let path=dir.join(format!("CVStudio-{prefix}-{}-{}.sqlite3",chrono::Utc::now().format("%Y%m%d-%H%M%S"),uuid::Uuid::new_v4()));
 let stage=Staged(dir.join(format!(".snapshot-{}.sqlite3",uuid::Uuid::new_v4())));
 conn.execute("VACUUM INTO ?1",[stage.0.to_string_lossy().as_ref()]).map_err(error)?;
 let check=Connection::open_with_flags(&stage.0,OpenFlags::SQLITE_OPEN_READ_WRITE).map_err(error)?;
 check.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON; DELETE FROM mcp_edit_grants;").map_err(error)?;
 integrity(&check)?;drop(check);
 fs::OpenOptions::new().write(true).open(&stage.0).map_err(error)?.sync_all().map_err(error)?;
 fs::hard_link(&stage.0,&path).map_err(error)?;Ok(path)}
fn integrity(conn:&Connection)->Result<(),String>{let s:String=conn.query_row("PRAGMA quick_check",[],|r|r.get(0)).map_err(error)?;if s!="ok"{return Err("La copia SQLite no supera quick_check".into());}let mut q=conn.prepare("PRAGMA foreign_key_check").map_err(error)?;if q.query([]).map_err(error)?.next().map_err(error)?.is_some(){return Err("La copia contiene referencias inválidas".into());}Ok(())}
fn schema(conn:&Connection)->Result<Vec<(String,String,String,String)>,String>{let mut q=conn.prepare("SELECT type,name,tbl_name,coalesce(sql,'') FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' ORDER BY type,name").map_err(error)?;let rows=q.query_map([],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).map_err(error)?;rows.collect::<Result<Vec<_>,_>>().map_err(error)}
fn check_schema(conn:&Connection,version:usize)->Result<(),String>{if !(1..=MIGRATIONS.len()).contains(&version){return Err("Versión de backup incompatible".into());}let expected=Connection::open_in_memory().map_err(error)?;for sql in &MIGRATIONS[..version]{expected.execute_batch(sql).map_err(error)?;}if schema(conn)?!=schema(&expected)?{return Err("El esquema SQLite no coincide con una versión de CV Studio".into());}Ok(())}
fn validate_rows(conn:&Connection)->Result<(),String>{
 for (query,check_revision) in [("SELECT id,revision,body FROM documents",true),("SELECT document_id,revision,body FROM revisions",true),("SELECT document_id,base_revision,body FROM drafts",true),("SELECT document_id,0,snapshot FROM export_records",false),("SELECT '',0,body FROM profiles",true)]{
  let mut q=conn.prepare(query).map_err(error)?;let mut rows=q.query([]).map_err(error)?;while let Some(row)=rows.next().map_err(error)?{let key:String=row.get(0).map_err(error)?;let revision:i64=row.get(1).map_err(error)?;let body:String=row.get(2).map_err(error)?;let doc:Value=serde_json::from_str(&body).map_err(error)?;let (id,rev)=validate_document(&doc)?;if (!key.is_empty()&&key!=id)||(check_revision&&rev!=revision){return Err("Identificador o revisión incoherente en backup".into());}}
 }
 let mut q=conn.prepare("SELECT id,visual_hash,ats_hash,base,folder FROM export_records").map_err(error)?;let mut rows=q.query([]).map_err(error)?;while let Some(row)=rows.next().map_err(error)?{let id:String=row.get(0).map_err(error)?;super::validate_id(&id)?;for i in [1,2]{let hash:String=row.get(i).map_err(error)?;if hash.len()!=64||!hash.bytes().all(|b|b.is_ascii_hexdigit()){return Err("Hash de exportación inválido".into());}}let base:String=row.get(3).map_err(error)?;let folder:String=row.get(4).map_err(error)?;if base.is_empty()||base.chars().count()>80||!base.chars().all(|c|c.is_alphanumeric()||matches!(c,'_'|'-'|' '))||!Path::new(&folder).is_absolute(){return Err("Registro de exportación inválido".into());}}
 let mut q=conn.prepare("SELECT t.trashed_at,d.trashed FROM trash_dates t JOIN documents d ON d.id=t.document_id").map_err(error)?;let mut rows=q.query([]).map_err(error)?;while let Some(row)=rows.next().map_err(error)?{let date:String=row.get(0).map_err(error)?;let trashed:bool=row.get(1).map_err(error)?;if !trashed||chrono::DateTime::parse_from_rfc3339(&date).is_err(){return Err("Fecha de papelera inválida".into());}}
 Ok(())
}
struct Staged(PathBuf);impl Drop for Staged{fn drop(&mut self){let _=fs::remove_file(&self.0);for suffix in ["-wal","-shm","-journal"]{let mut p=self.0.as_os_str().to_os_string();p.push(suffix);let _=fs::remove_file(PathBuf::from(p));}}}
#[tauri::command]
pub(crate) fn restore_library(state:State<Db>,app:AppHandle,bytes:Vec<u8>)->Result<String,String>{
 if bytes.len()>MAX_RESTORE||!bytes.starts_with(b"SQLite format 3\0"){return Err("Backup SQLite inválido o superior a 32 MiB".into());}
 let dir=managed_dir(&app)?;let stage=Staged(dir.join(format!(".restore-{}.sqlite3",uuid::Uuid::new_v4())));let mut f=fs::OpenOptions::new().create_new(true).write(true).open(&stage.0).map_err(error)?;f.write_all(&bytes).and_then(|_|f.sync_all()).map_err(error)?;drop(f);
 restore_staged(state,&dir,stage)
}
fn restore_staged(state:State<Db>,dir:&Path,stage:Staged)->Result<String,String>{
 {let mut source=Connection::open_with_flags(&stage.0,OpenFlags::SQLITE_OPEN_READ_WRITE).map_err(error)?;source.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;").map_err(error)?;let version:usize=source.query_row("PRAGMA user_version",[],|r|r.get::<_,u32>(0)).map_err(error)? as usize;check_schema(&source,version)?;integrity(&source)?;
  for sql in &MIGRATIONS[version..]{let tx=source.transaction().map_err(error)?;tx.execute_batch(sql).map_err(error)?;tx.commit().map_err(error)?;}check_schema(&source,MIGRATIONS.len())?;validate_rows(&source)?;integrity(&source)?;}
 let mut conn=state.0.lock().map_err(error)?;let safety=snapshot(&conn,dir,"before-restore")?;
 conn.execute("ATTACH DATABASE ?1 AS incoming",[stage.0.to_string_lossy().as_ref()]).map_err(error)?;
 let result=(||->Result<(),String>{let tx=conn.transaction_with_behavior(TransactionBehavior::Immediate).map_err(error)?;
  for (table,_) in COPY_TABLES.iter().rev(){tx.execute(&format!("DELETE FROM main.{table}"),[]).map_err(error)?;}
  for (table,columns) in COPY_TABLES{tx.execute(&format!("INSERT INTO main.{table}({columns}) SELECT {columns} FROM incoming.{table}"),[]).map_err(error)?;}
  // Old export paths are not consulted automatically. A user must explicitly reconcile a record.
  integrity(&tx)?;tx.commit().map_err(error)?;Ok(())})();
 let detached=conn.execute_batch("DETACH DATABASE incoming").map_err(error);
 result?;detached?;Ok(safety.to_string_lossy().into_owned())
}
#[derive(Serialize)]#[serde(rename_all="camelCase")]
pub(crate) struct ManagedBackup{pub name:String,pub bytes:u64,pub kind:String}
fn entries(dir:&Path)->Result<Vec<ManagedBackup>,String>{let mut out=Vec::new();for entry in fs::read_dir(dir).map_err(error)?{let entry=entry.map_err(error)?;if !entry.file_type().map_err(error)?.is_file(){continue;}let name=entry.file_name().to_string_lossy().into_owned();let kind=if name.starts_with("CVStudio-backup-"){"manual"}else if name.starts_with("CVStudio-auto-"){"auto"}else if name.starts_with("CVStudio-before-restore-"){"safety"}else{continue};let stem=match name.strip_suffix(".sqlite3"){Some(s)=>s,None=>continue};if !stem.get(stem.len().saturating_sub(36)..).is_some_and(|s|uuid::Uuid::parse_str(s).is_ok()){continue;}out.push(ManagedBackup{name,bytes:entry.metadata().map_err(error)?.len(),kind:kind.into()});}out.sort_by(|a,b|b.name.cmp(&a.name));Ok(out)}
#[tauri::command]pub(crate) fn managed_backup(state:State<Db>,app:AppHandle)->Result<String,String>{let dir=managed_dir(&app)?;let conn=state.0.lock().map_err(error)?;snapshot(&conn,&dir,"backup").map(|p|p.to_string_lossy().into_owned())}
#[tauri::command]pub(crate) fn list_managed_backups(app:AppHandle)->Result<Vec<ManagedBackup>,String>{entries(&managed_dir(&app)?)}
#[tauri::command]pub(crate) fn prune_managed_backups(state:State<Db>,app:AppHandle,keep:usize)->Result<usize,String>{if !(1..=40).contains(&keep){return Err("Retención entre 1 y 40 copias".into());}let _guard=state.0.lock().map_err(error)?;let dir=managed_dir(&app)?;let mut removed=0;for backup in entries(&dir)?.into_iter().filter(|x|x.kind=="manual").skip(keep){let path=dir.join(backup.name);if fs::symlink_metadata(&path).map_err(error)?.file_type().is_file(){fs::remove_file(path).map_err(error)?;removed+=1;}}Ok(removed)}

#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn known_schema_and_unexpected_trigger(){let db=Connection::open_in_memory().unwrap();for migration in MIGRATIONS{db.execute_batch(migration).unwrap();}assert!(check_schema(&db,4).is_ok());db.execute_batch("CREATE TRIGGER unexpected AFTER INSERT ON documents BEGIN DELETE FROM profiles; END;").unwrap();assert!(check_schema(&db,4).is_err());}
 #[test]fn rejects_unknown_schema_version(){let db=Connection::open_in_memory().unwrap();assert!(check_schema(&db,0).is_err());assert!(check_schema(&db,5).is_err());}
}

// Automatic snapshots are separate from manual and pre-restore backups.
#[tauri::command]
pub(crate) fn scheduled_backup(state:State<Db>,app:AppHandle)->Result<String,String>{let dir=managed_dir(&app)?;let conn=state.0.lock().map_err(error)?;snapshot(&conn,&dir,"auto").map(|p|p.to_string_lossy().into_owned())}
#[tauri::command]
pub(crate) fn prune_scheduled_backups(state:State<Db>,app:AppHandle,keep:usize)->Result<usize,String>{if !(1..=40).contains(&keep){return Err("Retención entre 1 y 40 copias".into());}let _guard=state.0.lock().map_err(error)?;let dir=managed_dir(&app)?;let mut removed=0;for backup in entries(&dir)?.into_iter().filter(|x|x.kind=="auto").skip(keep){let path=dir.join(backup.name);if fs::symlink_metadata(&path).map_err(error)?.file_type().is_file(){fs::remove_file(path).map_err(error)?;removed+=1;}}Ok(removed)}

/// Only restore a listed managed file. Copy through a bounded stream rather than JSON IPC.
#[tauri::command]
pub(crate) fn restore_managed_backup(state:State<Db>,app:AppHandle,name:String)->Result<String,String>{
 let dir=managed_dir(&app)?;let entry=entries(&dir)?.into_iter().find(|item|item.name==name).ok_or("Copia local no encontrada")?;
 if entry.bytes>MAX_MANAGED_RESTORE{return Err("La copia local supera 512 MiB".into());}
 let input=dir.join(&entry.name);let meta=fs::symlink_metadata(&input).map_err(error)?;if !meta.file_type().is_file()||meta.len()>MAX_MANAGED_RESTORE{return Err("Copia local inválida".into());}
 let mut file=fs::File::open(input).map_err(error)?;let mut header=[0u8;16];file.read_exact(&mut header).map_err(error)?;if &header!=b"SQLite format 3\0"{return Err("Cabecera SQLite inválida".into());}
 let stage=Staged(dir.join(format!(".restore-{}.sqlite3",uuid::Uuid::new_v4())));let mut output=fs::OpenOptions::new().write(true).create_new(true).open(&stage.0).map_err(error)?;output.write_all(&header).map_err(error)?;
 let copied=std::io::copy(&mut file.take(MAX_MANAGED_RESTORE-16+1),&mut output).map_err(error)?;if copied+16>MAX_MANAGED_RESTORE{return Err("La copia supera 512 MiB".into());}output.sync_all().map_err(error)?;drop(output);restore_staged(state,&dir,stage)
}

/// ZIP backups have precisely one named SQLite entry. Never extract paths from the archive.
const ZIP_ENTRY:&str="cvstudio.sqlite3";
const MAX_ZIP:u64=MAX_MANAGED_RESTORE+1024*1024;
fn copy_sqlite(mut reader:impl Read,output:&mut impl Write)->Result<u64,String>{
 let mut header=[0u8;16];reader.read_exact(&mut header).map_err(error)?;
 if &header!=b"SQLite format 3\0"{return Err("Cabecera SQLite inválida".into());}
 output.write_all(&header).map_err(error)?;
 let size=16+std::io::copy(&mut reader.take(MAX_MANAGED_RESTORE-16+1),output).map_err(error)?;
 if size>MAX_MANAGED_RESTORE{return Err("La copia supera 512 MiB".into());}Ok(size)
}
fn read_zip(reader:impl Read+std::io::Seek,output:&mut impl Write)->Result<(),String>{
 let mut archive=zip::ZipArchive::new(reader).map_err(error)?;
 if archive.len()!=1{return Err("El ZIP debe contener únicamente cvstudio.sqlite3".into());}
 let entry=archive.by_index(0).map_err(error)?;
 if entry.name()!=ZIP_ENTRY||!entry.is_file()||entry.size()>MAX_MANAGED_RESTORE||entry.size()<16||!matches!(entry.compression(),zip::CompressionMethod::Stored|zip::CompressionMethod::Deflated){return Err("Contenido de ZIP no válido".into());}
 let expected=entry.size();if copy_sqlite(entry,output)?!=expected{return Err("Tamaño ZIP incoherente".into());}Ok(())
}
fn write_zip(input:impl Read,output:impl Write+std::io::Seek)->Result<(),String>{
 let mut archive=zip::ZipWriter::new(output);
 archive.start_file(ZIP_ENTRY,zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated)).map_err(error)?;
 copy_sqlite(input,&mut archive)?;archive.finish().map_err(error)?;Ok(())
}
pub(super) fn export_zip(app:&AppHandle,folder:&str)->Result<String,String>{
 let dir=fs::canonicalize(folder).map_err(error)?;if !dir.is_dir(){return Err("Carpeta inválida".into());}
 let private_dir=managed_dir(app)?;
 let stage=Staged(private_dir.join(format!(".zip-source-{}.sqlite3",uuid::Uuid::new_v4())));
 {let state=app.state::<Db>();let conn=state.0.lock().map_err(error)?;conn.execute("VACUUM INTO ?1",[stage.0.to_string_lossy().as_ref()]).map_err(error)?;}
 let check=Connection::open_with_flags(&stage.0,OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(error)?;integrity(&check)?;drop(check);
 if fs::metadata(&stage.0).map_err(error)?.len()>MAX_MANAGED_RESTORE{return Err("La copia supera 512 MiB".into());}
 let nonce=uuid::Uuid::new_v4();let path=dir.join(format!("CVStudio-backup-{}-{nonce}.zip",chrono::Utc::now().format("%Y%m%d-%H%M%S")));
 let tmp=dir.join(format!(".cvstudio-backup-{nonce}.tmp"));
 let output=fs::OpenOptions::new().create_new(true).write(true).open(&tmp).map_err(error)?;
 // Only remove the temporary file created by this command, not any unrelated files.
 let result=(||->Result<(),String>{write_zip(fs::File::open(&stage.0).map_err(error)?,output)?;fs::OpenOptions::new().write(true).open(&tmp).map_err(error)?.sync_all().map_err(error)?;fs::hard_link(&tmp,&path).map_err(error)?;Ok(())})();
 let _=fs::remove_file(&tmp);result?;Ok(path.to_string_lossy().into_owned())
}
/// The selected path is obtained in Rust, never provided by the WebView.
#[tauri::command]
pub(crate) async fn restore_external_backup(app:AppHandle)->Result<Option<String>,String>{
 use tauri_plugin_dialog::DialogExt;
 let Some(selected)=app.dialog().file().add_filter("CV Studio SQLite / ZIP",&["sqlite3","sqlite","db","zip"]).blocking_pick_file() else{return Ok(None)};
 let input=selected.into_path().map_err(error)?;let dir=managed_dir(&app)?;
 let meta=fs::symlink_metadata(&input).map_err(error)?;if !meta.file_type().is_file()||meta.len()>MAX_ZIP{return Err("Copia externa inválida o demasiado grande".into());}
 let mut file=fs::File::open(&input).map_err(error)?;
 use std::io::{Seek,SeekFrom};let mut magic=[0u8;4];file.read_exact(&mut magic).map_err(error)?;file.seek(SeekFrom::Start(0)).map_err(error)?;
 let stage=Staged(dir.join(format!(".restore-{}.sqlite3",uuid::Uuid::new_v4())));let mut output=fs::OpenOptions::new().write(true).create_new(true).open(&stage.0).map_err(error)?;
 if &magic==b"PK\x03\x04"{read_zip(file,&mut output)?;}else{copy_sqlite(file,&mut output)?;}
 output.sync_all().map_err(error)?;drop(output);restore_staged(app.state::<Db>(),&dir,stage).map(Some)
}
#[cfg(test)]mod zip_tests{
 use super::*;use std::io::Cursor;
 #[test]fn archive_round_trip(){let bytes=b"SQLite format 3\0example";let mut zip=Cursor::new(Vec::new());write_zip(&bytes[..],&mut zip).unwrap();zip.set_position(0);let mut output=Vec::new();read_zip(zip,&mut output).unwrap();assert_eq!(output,bytes);}
 #[test]fn rejects_traversal_and_extra_entries(){for names in [vec!["../cvstudio.sqlite3"],vec![ZIP_ENTRY,"extra"]]{let mut zip=Cursor::new(Vec::new());{let mut writer=zip::ZipWriter::new(&mut zip);for name in names{writer.start_file(name,zip::write::SimpleFileOptions::default()).unwrap();writer.write_all(b"SQLite format 3\0example").unwrap();}writer.finish().unwrap();}zip.set_position(0);assert!(read_zip(zip,&mut Vec::new()).is_err());}}
 #[test]fn rejects_bad_sqlite_header(){assert!(write_zip(&b"invalid file header"[..],Cursor::new(Vec::new())).is_err());}
}
