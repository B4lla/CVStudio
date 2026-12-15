//! A revocable local MCP connection to one saved CV.
use crate::{error, mcp, mcp_create, save_in_tx_detailed, validate_id, validation, Db};
use rusqlite::{
    params, Connection, OpenFlags, OptionalExtension, Transaction, TransactionBehavior,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
    time::Duration,
};
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

const DISCONNECTED: &str = "The CV Studio editing connection is inactive";
const STORAGE: &str = "CV Studio database could not be accessed";
const STALE: &str = "REVISION_CONFLICT: the saved revision changed; call cv_index for the current revision before retrying. The connection does not need to be recreated";

#[derive(Serialize)]
pub(crate) struct EditConnection {
    command: String,
    args: Vec<String>,
}

fn grant_file(root: &Path, grant: Uuid) -> PathBuf {
    root.join("mcp").join(format!("{grant}.cvlink"))
}

fn config(path: &Path) -> Result<EditConnection, String> {
    Ok(EditConnection {
        command: std::env::current_exe()
            .map_err(error)?
            .into_os_string()
            .into_string()
            .map_err(|_| "Ruta del ejecutable no representable")?,
        args: vec![
            "--mcp-edit".into(),
            path.to_str()
                .ok_or("Ruta de conexión no representable")?
                .into(),
        ],
    })
}

fn verifier(token: Uuid) -> String {
    format!("{:x}", Sha256::digest(token.as_bytes()))
}

fn find_grant(conn: &Connection, id: &str) -> Result<Option<Uuid>, String> {
    let value: Option<String> = conn
        .query_row(
            "SELECT grant_id FROM mcp_edit_grants WHERE document_id=?1",
            [id],
            |row| row.get(0),
        )
        .optional()
        .map_err(error)?;
    value
        .map(|value| Uuid::parse_str(&value).map_err(error))
        .transpose()
}

#[tauri::command]
pub(crate) fn edit_connection(
    app: AppHandle,
    state: State<Db>,
    id: String,
) -> Result<Option<EditConnection>, String> {
    validate_id(&id)?;
    let root = app.path().app_data_dir().map_err(error)?;
    let conn = state.0.lock().map_err(error)?;
    let Some(grant) = find_grant(&conn, &id)? else {
        return Ok(None);
    };
    let path = grant_file(&root, grant);
    if !path.is_file() {
        return Ok(None);
    }
    config(&path).map(Some)
}

#[tauri::command]
pub(crate) fn start_edit(
    app: AppHandle,
    state: State<Db>,
    id: String,
    revision: i64,
) -> Result<EditConnection, String> {
    validate_id(&id)?;
    let root = app.path().app_data_dir().map_err(error)?;
    let dir = root.join("mcp");
    fs::create_dir_all(&dir).map_err(error)?;
    if fs::symlink_metadata(&dir)
        .map_err(error)?
        .file_type()
        .is_symlink()
    {
        return Err("Carpeta de conexiones no válida".into());
    }

    let mut conn = state.0.lock().map_err(error)?;
    let tx = conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(error)?;
    let ready: bool = tx
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM documents WHERE id=?1 AND revision=?2 AND trashed=0
         AND NOT EXISTS(SELECT 1 FROM drafts WHERE document_id=?1))",
            params![id, revision],
            |row| row.get(0),
        )
        .map_err(error)?;
    if !ready {
        return Err("Guarda el CV y vuelve a abrirlo si hay un conflicto de revisión.".into());
    }

    let previous = find_grant(&tx, &id)?;
    let grant = Uuid::new_v4();
    let token = Uuid::new_v4();
    let path = grant_file(&root, grant);
    mcp::validate_local_path(&path, "cvlink").map_err(str::to_owned)?;
    let connection = config(&path)?;
    tx.execute(
        "INSERT INTO mcp_edit_grants(document_id,grant_id,verifier) VALUES(?1,?2,?3)
         ON CONFLICT(document_id) DO UPDATE SET grant_id=excluded.grant_id,verifier=excluded.verifier",
        params![id, grant.to_string(), verifier(token)],
    ).map_err(error)?;
    let file = path.to_str().ok_or("Ruta de conexión no representable")?;
    crate::write_new_file(file, token.to_string().as_bytes(), "cvlink")?;
    if let Err(failure) = tx.commit() {
        let _ = fs::remove_file(&path);
        return Err(error(failure));
    }
    if let Some(previous) = previous {
        let _ = fs::remove_file(grant_file(&root, previous));
    }
    Ok(connection)
}

#[tauri::command]
pub(crate) fn stop_edit(app: AppHandle, state: State<Db>, id: String) -> Result<(), String> {
    validate_id(&id)?;
    let mut conn = state.0.lock().map_err(error)?;
    let tx = conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(error)?;
    let previous = find_grant(&tx, &id)?;
    tx.execute("DELETE FROM mcp_edit_grants WHERE document_id=?1", [&id])
        .map_err(error)?;
    tx.commit().map_err(error)?;
    if let (Some(grant), Ok(root)) = (previous, app.path().app_data_dir()) {
        let _ = fs::remove_file(grant_file(&root, grant));
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn read_cv_update(
    state: State<Db>,
    id: String,
    revision: i64,
) -> Result<Option<Value>, String> {
    validate_id(&id)?;
    let conn = state.0.lock().map_err(error)?;
    let raw: Option<String> = conn
        .query_row(
            "SELECT body FROM documents WHERE id=?1 AND revision>?2 AND trashed=0",
            params![id, revision],
            |row| row.get(0),
        )
        .optional()
        .map_err(error)?;
    raw.map(crate::parse).transpose()
}

pub(super) struct Live {
    conn: Connection,
    grant: String,
    verifier: String,
}

impl Live {
    pub(super) fn open(path: &Path) -> Result<Self, &'static str> {
        mcp::validate_local_path(path, "cvlink")?;
        let grant = path
            .file_stem()
            .and_then(|value| value.to_str())
            .and_then(|value| Uuid::parse_str(value).ok())
            .ok_or(DISCONNECTED)?;
        let dir = path
            .parent()
            .filter(|dir| dir.file_name().and_then(|name| name.to_str()) == Some("mcp"))
            .ok_or(DISCONNECTED)?;
        let metadata = fs::symlink_metadata(path).map_err(|_| DISCONNECTED)?;
        if !metadata.file_type().is_file() || metadata.len() != 36 {
            return Err(DISCONNECTED);
        }
        let token = fs::read_to_string(path).map_err(|_| DISCONNECTED)?;
        let token = Uuid::parse_str(&token).map_err(|_| DISCONNECTED)?;
        let database = dir.parent().ok_or(DISCONNECTED)?.join("cvstudio.sqlite3");
        let conn = Connection::open_with_flags(database, OpenFlags::SQLITE_OPEN_READ_WRITE)
            .map_err(|_| STORAGE)?;
        conn.busy_timeout(Duration::from_secs(5))
            .map_err(|_| STORAGE)?;
        conn.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;")
            .map_err(|_| STORAGE)?;
        let schema: usize = conn.query_row("PRAGMA user_version", [], |row| row.get(0)).map_err(|_| STORAGE)?;
        if schema < crate::MIGRATIONS.len() {
            return Err("DATABASE_UPGRADE_REQUIRED: open the updated CV Studio desktop application once, then authorize editing again");
        }
        if schema > crate::MIGRATIONS.len() {
            return Err("SERVER_UPGRADE_REQUIRED: this executable is older than the CV Studio database; restart the client with the current executable");
        }
        Ok(Self {
            conn,
            grant: grant.to_string(),
            verifier: verifier(token),
        })
    }

    fn document(tx: &Transaction<'_>, grant: &str, verifier: &str) -> Result<Value, &'static str> {
        let raw: Option<(String, i64, String)> = tx
            .query_row(
                "SELECT d.id,d.revision,d.body FROM mcp_edit_grants g JOIN documents d ON d.id=g.document_id
             WHERE g.grant_id=?1 AND g.verifier=?2 AND d.trashed=0",
                params![grant, verifier],
                |row| Ok((row.get(0)?,row.get(1)?,row.get(2)?)),
            )
            .optional()
            .map_err(|_| STORAGE)?;
        let (id, revision, body) = raw.ok_or(DISCONNECTED)?;
        let document = serde_json::from_str(&body).map_err(|_| "INVALID_SAVED_DOCUMENT: saved CV is not valid JSON")?;
        let (body_id, body_revision) = crate::validate_document(&document).map_err(|_| "INVALID_SAVED_DOCUMENT: saved CV violates the schema")?;
        if body_id != id.as_str() || body_revision != revision {
            return Err("REVISION_METADATA_CONFLICT: saved CV metadata disagrees with the database; reopen or recover the CV in CV Studio");
        }
        Ok(document)
    }

    pub(super) fn read(
        &mut self,
        query: impl FnOnce(&Value) -> Result<Value, &'static str>,
    ) -> Result<Value, &'static str> {
        let tx = self.conn.transaction().map_err(|_| STORAGE)?;
        let doc = Self::document(&tx, &self.grant, &self.verifier)?;
        query(&doc)
    }

    pub(super) fn create(&mut self, input: mcp_create::Create) -> Result<Value, &'static str> {
        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate).map_err(|_| STORAGE)?;
        let mut doc = Self::document(&tx, &self.grant, &self.verifier)?;
        if doc["revision"].as_i64() != Some(input.revision) { return Err(STALE); }
        let dirty: bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM drafts WHERE document_id=?1)",
            [doc["id"].as_str()], |row| row.get(0)).map_err(|_| STORAGE)?;
        if dirty { return Err("Save the draft in CV Studio before applying AI changes"); }
        let mut result = mcp_create::apply(&mut doc, input)?;
        let doc = save_in_tx_detailed(&tx, doc).map_err(|e| e.mcp_message())?;
        tx.commit().map_err(|_| STORAGE)?;
        result["revision"] = doc["revision"].clone();
        Ok(result)
    }

    pub(super) fn update(&mut self, patch: Patch) -> Result<Value, &'static str> {
        if patch.changes.is_empty() || patch.changes.len() > 10 {
            return Err("Send between 1 and 10 changes");
        }
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|_| STORAGE)?;
        let mut doc = Self::document(&tx, &self.grant, &self.verifier)?;
        if doc["revision"].as_i64() != Some(patch.revision) {
            return Err(STALE);
        }
        let dirty: bool = tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM drafts WHERE document_id=?1)",
                [doc["id"].as_str()],
                |row| row.get(0),
            )
            .map_err(|_| STORAGE)?;
        if dirty {
            return Err("Save the draft in CV Studio before applying AI changes");
        }
        let mut targets = HashSet::new();
        let mut updated = 0;
        for change in patch.changes {
            if !targets.insert(change.target.clone()) {
                return Err("A field can appear only once in an update");
            }
            if apply(&mut doc, change)? {
                updated += 1;
            }
        }
        if updated == 0 {
            return Ok(json!({"revision":patch.revision,"updated":0}));
        }
        let doc = save_in_tx_detailed(&tx, doc)
            .map_err(|e| e.mcp_message())?;
        tx.commit().map_err(|_| STORAGE)?;
        Ok(json!({"revision":doc["revision"],"updated":updated}))
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Patch {
    revision: i64,
    changes: Vec<Change>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Change {
    target: String,
    value: Value,
}

const ENTRY_TEXT: [&str; 4] = ["description", "achievements", "responsibilities", "bullets"];

fn visible(rule: &Value) -> bool {
    rule.is_null() || (rule["enabled"] == true && rule["ats"] != false)
}

fn section_visible(section: &Value) -> bool {
    section["kind"] != "reference" && visible(&section["visibility"])
}

fn allowed_entry(entry: &Value, field: &str) -> bool {
    visible(&entry["visibility"])
        && ENTRY_TEXT.contains(&field)
        && validation::fields(entry["kind"].as_str().unwrap_or_default()).contains(&field)
        && visible(&entry["fieldVisibility"][field])
}

fn valid_text(value: &Value) -> bool {
    value.as_str().is_some_and(|text| {
        text.encode_utf16().count() <= 4000
            && !text
                .chars()
                .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
    })
}

fn apply(doc: &mut Value, change: Change) -> Result<bool, &'static str> {
    let invalid = "The target is not an editable, ATS-visible text field. Use cv_create to create sections, entries or other fields";
    let field = change.target.rsplit(':').next().unwrap_or_default();
    let valid = if matches!(field, "achievements" | "responsibilities" | "bullets") {
        change
            .value
            .as_array()
            .is_some_and(|items| items.len() <= 30 && items.iter().all(valid_text))
    } else {
        valid_text(&change.value)
    };
    if !valid {
        return Err("Use a text value of up to 4000 characters or a list of up to 30 text items");
    }

    let destination = match change.target.as_str() {
        "summary" if visible(&doc["summaryVisibility"]) => &mut doc["summary"],
        "headline" if visible(&doc["personal"]["fieldVisibility"]["headline"]) => {
            &mut doc["personal"]["headline"]
        }
        target => {
            let (id, field) = target.split_once(':').ok_or(invalid)?;
            let sections = doc["sections"].as_array_mut().ok_or(invalid)?;
            let entry = sections
                .iter_mut()
                .filter(|section| section_visible(section))
                .filter_map(|section| section["entries"].as_array_mut())
                .flatten()
                .find(|entry| entry["id"] == id && allowed_entry(entry, field))
                .ok_or(invalid)?;
            &mut entry["fields"][field]
        }
    };
    if *destination == change.value {
        return Ok(false);
    }
    *destination = change.value;
    Ok(true)
}

fn sections(doc: &Value) -> Vec<&Value> {
    let mut result: Vec<_> = doc["sections"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|section| section_visible(section))
        .collect();
    result.sort_by_key(|section| section["order"].as_u64().unwrap_or_default());
    result
}

fn section_title(section: &Value) -> &str {
    let kind = section["kind"].as_str().unwrap_or("section");
    if kind == "custom" {
        return section["atsCategory"].as_str().unwrap_or(kind);
    }
    kind
}

pub(super) fn index(doc: &Value, offset: usize, page_size: usize) -> Result<Value, &'static str> {
    let sections = sections(doc);
    let titles = std::iter::once("profile").chain(sections.iter().copied().map(section_title));
    let count = sections.len() + 1;
    if offset > count {
        return Err("Offset is outside the index");
    }
    let page: Vec<_> = titles
        .enumerate()
        .skip(offset)
        .take(page_size)
        .map(|(index, title)| {
            let title: String = title.chars().take(80).collect();
            if index == 0 { json!({"id":index+1,"title":title}) } else { json!({"id":index+1,"title":title,"sectionId":sections[index-1]["id"],"kind":sections[index-1]["kind"]}) }
        })
        .collect();
    let end = offset + page.len();
    Ok(
        json!({"locale":doc["locale"],"revision":doc["revision"],"sections":page,"next":(end<count).then_some(end),"mode":"edit","creationAvailable":true,"inspectionAvailable":true,"serverVersion":env!("CARGO_PKG_VERSION"),"hasProfessionalSections":count>1}),
    )
}

fn text_line(lines: &mut Vec<String>, label: &str, value: &Value) {
    if let Some(value) = value.as_str().filter(|text| !text.trim().is_empty()) {
        lines.push(format!("{label}: {value}"));
    }
}

pub(super) fn section_text(doc: &Value, section: usize) -> Result<(String, String), &'static str> {
    let mut lines = Vec::new();
    if section == 1 {
        if visible(&doc["personal"]["fieldVisibility"]["headline"]) {
            lines.push(format!(
                "headline: {}",
                doc["personal"]["headline"].as_str().unwrap_or_default()
            ));
        }
        if visible(&doc["summaryVisibility"]) {
            lines.push(format!(
                "summary: {}",
                doc["summary"].as_str().unwrap_or_default()
            ));
        }
        return Ok(("profile".into(), lines.join("\n")));
    }
    let sections = sections(doc);
    let section = section
        .checked_sub(2)
        .and_then(|index| sections.get(index))
        .ok_or("Section is not in this CV")?;
    let title = section_title(section).chars().take(80).collect();
    for entry in section["entries"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|entry| visible(&entry["visibility"]))
    {
        let id = entry["id"].as_str().unwrap_or_default();
        lines.push(format!("entryId: {id}"));
        for field in [
            "position",
            "company",
            "qualification",
            "institution",
            "title",
            "organization",
            "role",
            "field",
            "subtitle",
            "level",
            "modality",
            "duration",
            "certificate",
            "location",
            "credentialId",
            "grade",
            "eqfLevel",
        ] {
            if visible(&entry["fieldVisibility"][field]) {
                text_line(&mut lines, field, &entry["fields"][field]);
            }
        }
        if visible(&entry["fieldVisibility"]["dates"]) && entry["fields"]["dates"].is_object() {
            lines.push(format!("dates: {}", entry["fields"]["dates"]));
        }
        if visible(&entry["fieldVisibility"]["technologies"]) {
            if let Some(items) = entry["fields"]["technologies"].as_array() {
                let technologies = items.iter().filter_map(Value::as_str).collect::<Vec<_>>();
                if !technologies.is_empty() {
                    lines.push(format!("technologies: {}", technologies.join(", ")));
                }
            }
        }
        for field in ENTRY_TEXT
            .into_iter()
            .filter(|field| allowed_entry(entry, field))
        {
            let value = &entry["fields"][field];
            let value = if let Some(text) = value.as_str() {
                text.to_owned()
            } else if let Some(items) = value.as_array() {
                items
                    .iter()
                    .filter_map(Value::as_str)
                    .map(|text| format!("- {text}"))
                    .collect::<Vec<_>>()
                    .join("\n")
            } else {
                String::new()
            };
            lines.push(format!("{id}:{field}: {value}"));
        }
        lines.push(String::new());
    }
    Ok((title, lines.join("\n")))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all="camelCase")]
pub(super) struct InspectArgs {
    section_id: Option<String>,
    entry_id: Option<String>,
    field: Option<String>,
    revision: Option<i64>,
    #[serde(default)]
    offset: usize,
    limit: Option<usize>,
}
fn state(rule: &Value, field: &str, value: &Value) -> &'static str {
    if !visible(rule) { "notShared" }
    else if mcp_create::has_content(field,value) { "filled" }
    else if field == "url" && value.as_str().is_some_and(|s|!s.trim().is_empty()) { "invalidUrl" }
    else { "empty" }
}
pub(super) fn inspect(doc: &Value, args: InspectArgs) -> Result<Value,&'static str> {
    let rev=doc["revision"].as_i64().ok_or(STORAGE)?;
    if args.revision.is_some_and(|requested|requested!=rev) {return Err(STALE);}
    let Some(section_id)=args.section_id else {
        if args.entry_id.is_some()||args.field.is_some()||args.offset!=0||args.limit.is_some(){return Err("Specify sectionId before entryId, field or pagination");}
        let mut personal=serde_json::Map::new();
        for key in ["fullName","nameParts","headline","email","phone","city","country","address","nationality","workPermit"] {
            personal.insert(key.into(),json!(state(&doc["personal"]["fieldVisibility"][key],key,&doc["personal"][key])));
        }
        let link_count=doc["personal"]["links"].as_array().into_iter().flatten()
            .filter(|l|l["visible"]==true&&l["ats"]!=false).count();
        return Ok(json!({"revision":rev,"personalFields":personal,
            "summary":state(&doc["summaryVisibility"],"summary",&doc["summary"]),
            "photo":if doc.get("photo").is_none(){"empty"}else if doc["photo"]["visible"]==true{"filled"}else{"notShared"},
            "sharedLinkCount":link_count,"privateValuesRedacted":true}));
    };
    let section=sections(doc).into_iter().find(|s|s["id"]==section_id).ok_or("Section not shared or not found")?;
    let kind=section["kind"].as_str().ok_or(STORAGE)?;
    let fields=validation::fields(kind);
    let mut entries:Vec<_>=section["entries"].as_array().into_iter().flatten().filter(|e|visible(&e["visibility"])).collect();
    entries.sort_by_key(|e|e["order"].as_u64().unwrap_or_default());
    if let Some(entry_id)=args.entry_id {
        let entry=entries.into_iter().find(|e|e["id"]==entry_id).ok_or("Entry not shared or not found")?;
        if let Some(field)=args.field {
            if !fields.contains(&field.as_str()) || field=="permission"||field=="contact" {return Err("Field is not shared or not supported");}
            let rule=&entry["fieldVisibility"][&field];
            if !visible(rule){return Err("Field is not shared");}
            let value=&entry["fields"][&field];
            if field=="url"&&value.as_str().is_some_and(|s|s.contains('?')||s.contains('#')||!mcp_create::has_content("url",value)){
                return Ok(json!({"revision":rev,"entryId":entry_id,"field":field,"state":"redacted","reason":"URL is invalid or contains query or fragment; inspect it in CV Studio"}));
            }
            let limit=args.limit.unwrap_or(1200);
            if !(1..=2400).contains(&limit){return Err("Field limit must be between 1 and 2400 characters");}
            let serialized=value.to_string();let size=serialized.chars().count();
            if args.offset>size{return Err("Offset is outside the field");}
            if args.offset==0&&size<=limit {
                return Ok(json!({"revision":rev,"entryId":entry_id,"field":field,"state":state(rule,&field,value),"value":value,"next":null}));
            }
            let end=size.min(args.offset+limit);
            let fragment:String=serialized.chars().skip(args.offset).take(end-args.offset).collect();
            return Ok(json!({"revision":rev,"entryId":entry_id,"field":field,"state":state(rule,&field,value),"jsonFragment":fragment,"next":(end<size).then_some(end)}));
        }
        if args.offset!=0||args.limit.is_some(){return Err("Entry metadata does not support pagination; select a field");}
        let statuses:serde_json::Map<String,Value>=fields.iter().filter(|&&key|key!="permission"&&key!="contact")
            .map(|&key|(key.into(),json!(state(&entry["fieldVisibility"][key],key,&entry["fields"][key])))).collect();
        return Ok(json!({"revision":rev,"sectionId":section_id,"entryId":entry_id,"kind":kind,
            "fields":statuses,"outputs":{"visual":mcp_create::entry_output(&section["visibility"],entry,"visual"),
            "europass":mcp_create::entry_output(&section["visibility"],entry,"visual"),
            "ats":mcp_create::entry_output(&section["visibility"],entry,"ats")}}));
    }
    if args.field.is_some(){return Err("Specify entryId before field");}
    let limit=args.limit.unwrap_or(10);
    if !(1..=20).contains(&limit)||args.offset>entries.len(){return Err("Invalid entry pagination");}
    let end=entries.len().min(args.offset+limit);
    let page:Vec<_>=entries[args.offset..end].iter().map(|e|json!({
        "entryId":e["id"],"outputs":{"visual":mcp_create::entry_output(&section["visibility"],e,"visual"),
        "europass":mcp_create::entry_output(&section["visibility"],e,"visual"),"ats":mcp_create::entry_output(&section["visibility"],e,"ats")}
    })).collect();
    Ok(json!({"revision":rev,"sectionId":section_id,"kind":kind,"entries":page,"next":(end<entries.len()).then_some(end)}))
}
