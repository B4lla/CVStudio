//! Additive, revision-checked construction of the selected CV.
use crate::validation;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use uuid::Uuid;

const KINDS: [&str; 17] = ["experience", "internship", "education", "certification",
    "course", "technicalSkill", "softSkill", "language", "project", "award",
    "volunteer", "publication", "event", "affiliation", "reference", "additional", "custom"];
const PERSONAL: [&str; 9] = ["fullName", "headline", "email", "phone", "city",
    "country", "address", "nationality", "workPermit"];
const INVALID: &str = "Invalid creation data or unsupported field";
const EXISTS: &str = "A supplied field already contains data; creation does not overwrite existing data";

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Create {
    pub(super) revision: i64,
    #[serde(default)]
    personal: Map<String, Value>,
    summary: Option<String>,
    #[serde(default)]
    links: Vec<Link>,
    #[serde(default)]
    sections: Vec<Section>,
    #[serde(default)]
    fill_entries: Vec<Fill>,
    #[serde(default)]
    tags: Vec<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Section {
    kind: String,
    section_id: Option<String>,
    title_override: Option<String>,
    ats_category: Option<String>,
    manual_order: Option<bool>,
    visibility: Option<Value>,
    #[serde(default)]
    entries: Vec<Entry>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Entry {
    fields: Map<String, Value>,
    visibility: Option<Value>,
    field_visibility: Option<Value>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Fill {
    entry_id: String,
    kind: String,
    fields: Map<String, Value>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Link {
    label: String,
    url: String,
    #[serde(default = "yes")]
    visible: bool,
    visual: Option<bool>,
    ats: Option<bool>,
}
fn yes() -> bool { true }

fn object(properties: Value, required: &[&str]) -> Value {
    json!({"type":"object","properties":properties,"required":required,"additionalProperties":false})
}
fn string(max: usize) -> Value { json!({"type":"string","maxLength":max}) }
fn array(items: Value, max: usize) -> Value {
    json!({"type":"array","items":items,"maxItems":max})
}
fn visibility() -> Value {
    object(json!({"enabled":{"type":"boolean"},"visual":{"type":"boolean"},"ats":{"type":"boolean"}}), &["enabled"])
}
fn partial_date() -> Value {
    object(json!({"year":{"type":"integer","minimum":1900,"maximum":2200},
        "month":{"type":"integer","minimum":1,"maximum":12},
        "day":{"type":"integer","minimum":1,"maximum":31}}), &["year"])
}
fn field_schema(field: &str) -> Value {
    match field {
        "dates" => object(json!({"start":partial_date(),"end":partial_date(),"current":{"type":"boolean"}}), &["current"]),
        "permission" => json!({"type":"boolean"}),
        "responsibilities" | "achievements" | "technologies" | "bullets" => array(string(12000),100),
        "eqfLevel" => json!({"type":"string","enum":["","1","2","3","4","5","6","7","8"]}),
        _ => string(12000),
    }
}
fn fields_schema(kind: &str) -> Value {
    let properties: Map<String, Value> = validation::fields(kind).iter()
        .map(|&field| (field.to_owned(), field_schema(field))).collect();
    object(Value::Object(properties), &[])
}
pub(super) fn schema() -> Value {
    let mut personal: Map<String, Value> = PERSONAL.iter().map(|&k|(k.to_owned(),string(12000))).collect();
    personal.insert("nameParts".into(),object(json!({"given":string(150),"family":string(150)}),&["given","family"]));
    let sections: Vec<Value> = KINDS.iter().map(|&kind| {
        let field_vis: Map<String, Value> = validation::fields(kind).iter()
            .filter(|&&k|k!="permission").map(|&k|(k.to_owned(),visibility())).collect();
        let entry = object(json!({"fields":fields_schema(kind),"visibility":visibility(),
            "fieldVisibility":object(Value::Object(field_vis),&[])}), &["fields"]);
        object(json!({"kind":{"type":"string","const":kind},
            "sectionId":{"type":"string","format":"uuid","description":"Omit to create a section; supply UUID from cv_index to append without changing its metadata."},
            "titleOverride":string(150),"atsCategory":{"type":"string","enum":KINDS},
            "manualOrder":{"type":"boolean"},"visibility":visibility(),"entries":array(entry,100)}),&["kind"])
    }).collect();
    let fills: Vec<Value> = KINDS.iter().map(|&kind|object(json!({
        "entryId":{"type":"string","format":"uuid"},"kind":{"type":"string","const":kind},
        "fields":fields_schema(kind)}),&["entryId","kind","fields"])).collect();
    object(json!({
        "revision":{"type":"integer","minimum":1},
        "personal":object(Value::Object(personal),&[]),
        "summary":string(12000),
        "links":array(object(json!({"label":string(200),"url":string(12000),"visible":{"type":"boolean"},
            "visual":{"type":"boolean"},"ats":{"type":"boolean"}}),&["label","url"]),50),
        "sections":array(json!({"oneOf":sections}),100),
        "fillEntries":array(json!({"oneOf":fills}),100),
        "tags":array(string(100),30)
    }),&["revision"])
}
fn visible(rule: &Value) -> bool {
    rule.is_null() || (rule["enabled"] == true && rule["ats"] != false)
}
fn next_order(items: &[Value]) -> Result<u64, &'static str> {
    let order = items.iter().filter_map(|item|item["order"].as_u64()).max().map_or(0,|n|n+1);
    if order > 10000 { return Err("No free ordering slot"); }
    Ok(order)
}
fn blank(value: &Value) -> bool {
    value.is_null() || value.as_str().is_some_and(|s|s.trim().is_empty())
        || value.as_array().is_some_and(|a|a.is_empty())
}
fn check_fields(kind: &str, fields: &Map<String, Value>) -> Result<(), &'static str> {
    if fields.is_empty() || fields.keys().any(|k|!validation::fields(kind).contains(&k.as_str())) {
        return Err(INVALID);
    }
    if kind == "reference" && fields.get("contact").is_some_and(|v| !blank(v))
        && fields.get("permission") != Some(&Value::Bool(true)) {
        return Err("Reference contact requires explicit permission to share");
    }
    if let Some(d) = fields.get("dates") {
        // Partial dates only conflict when their known ranges cannot overlap.
        fn bound(v: &Value, end: bool) -> Option<(i64,i64,i64)> {
            Some((v["year"].as_i64()?,v["month"].as_i64().unwrap_or(if end {12} else {1}),
                v["day"].as_i64().unwrap_or(if end {31} else {1})))
        }
        if let (Some(start), Some(end)) = (bound(&d["start"],false),bound(&d["end"],true)) {
            if start > end { return Err("Start date is after end date"); }
        }
    }
    Ok(())
}
fn check_url(url: &str) -> bool {
    // Match the editor's HTTP(S)-only policy, without accepting credentials.
    let Some(rest) = url.strip_prefix("https://").or_else(||url.strip_prefix("http://")) else {return false;};
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    !authority.is_empty() && !authority.contains('@') && !url.contains('\\')
        && !url.chars().any(|c|c.is_whitespace()||c.is_control())
}

pub(super) fn apply(doc: &mut Value, input: Create) -> Result<Value, &'static str> {
    if input.sections.len()>100 || input.fill_entries.len()>100 || input.links.len()>50 || input.tags.len()>30 {
        return Err(INVALID);
    }
    let mut profile = 0usize;
    let mut new_links = Vec::new();
    let mut new_sections = Vec::new();
    let mut new_entries = Vec::new();
    let mut filled = 0usize;
    let mut tags = 0usize;
    let had_name = !blank(&doc["personal"]["fullName"]);
    for (key,value) in input.personal {
        if !PERSONAL.contains(&key.as_str()) && key!="nameParts" { return Err(INVALID); }
        if key!="nameParts" && !value.is_string() { return Err(INVALID); }
        if !blank(&doc["personal"][&key]) { return Err(EXISTS); }
        if key!="fullName" && key!="nameParts" && !visible(&doc["personal"]["fieldVisibility"][&key]) {
            return Err("Cannot write a hidden personal field");
        }
        if key=="nameParts" && had_name {
            return Err(EXISTS);
        }
        if !blank(&value) {
            doc["personal"][&key] = value;
            profile += 1;
        }
    }
    if let Some(summary) = input.summary {
        if !blank(&doc["summary"]) { return Err(EXISTS); }
        if !visible(&doc["summaryVisibility"]) { return Err("Cannot write a hidden summary"); }
        if !summary.trim().is_empty() { doc["summary"]=json!(summary); profile+=1; }
    }
    let links = doc["personal"]["links"].as_array_mut().ok_or(INVALID)?;
    for link in input.links {
        if link.label.trim().is_empty() || !check_url(&link.url) { return Err("Supply a label and an HTTP(S) URL without credentials"); }
        if links.iter().any(|l|l["url"]==link.url) { return Err("A link with this URL already exists"); }
        let id = Uuid::new_v4().to_string();
        let mut value = json!({"id":id,"label":link.label,"url":link.url,"visible":link.visible});
        if let Some(v)=link.visual {value["visual"]=json!(v);}
        if let Some(v)=link.ats {value["ats"]=json!(v);}
        links.push(value);
        new_links.push(id);
    }
    let sections = doc["sections"].as_array_mut().ok_or(INVALID)?;
    for spec in input.sections {
        if !KINDS.contains(&spec.kind.as_str()) || spec.entries.len()>100 { return Err(INVALID); }
        let section = if let Some(id)=spec.section_id {
            if spec.title_override.is_some() || spec.ats_category.is_some() || spec.manual_order.is_some() || spec.visibility.is_some() {
                return Err("Existing section metadata cannot be overwritten");
            }
            if spec.entries.is_empty() {return Err("Supply entries to append to an existing section");}
            sections.iter_mut().find(|s|s["id"]==id && s["kind"]==spec.kind && s["kind"]!="reference" && visible(&s["visibility"]))
                .ok_or("Section not available for creation")?
        } else {
            let id=Uuid::new_v4().to_string();
            let order=next_order(sections)?;
            let mut s=json!({"id":id,"kind":spec.kind,"order":order,
                "visibility":spec.visibility.unwrap_or_else(||json!({"enabled":spec.kind!="reference"})),
                "manualOrder":spec.manual_order.unwrap_or(false),"entries":[]});
            if let Some(t)=spec.title_override {s["titleOverride"]=json!(t);}
            if let Some(k)=spec.ats_category {s["atsCategory"]=json!(k);}
            sections.push(s);
            new_sections.push(json!({"sectionId":id,"kind":spec.kind}));
            sections.last_mut().ok_or(INVALID)?
        };
        let sid=section["id"].as_str().ok_or(INVALID)?.to_owned();
        let entries=section["entries"].as_array_mut().ok_or(INVALID)?;
        for entry in spec.entries {
            check_fields(&spec.kind,&entry.fields)?;
            let fields=Value::Object(entry.fields);
            if entries.iter().any(|e|e["fields"]==fields) {return Err("An identical entry already exists in this section");}
            let id=Uuid::new_v4().to_string();
            let order=next_order(entries)?;
            let mut value=json!({"id":id,"kind":spec.kind,"order":order,
                "visibility":entry.visibility.unwrap_or_else(||json!({"enabled":true})),"fields":fields});
            if let Some(rules)=entry.field_visibility {value["fieldVisibility"]=rules;}
            entries.push(value);
            new_entries.push(json!({"entryId":id,"sectionId":sid,"kind":spec.kind}));
        }
    }
    for fill in input.fill_entries {
        check_fields(&fill.kind,&fill.fields)?;
        let entry=sections.iter_mut()
            .filter(|s|s["kind"]==fill.kind && s["kind"]!="reference" && visible(&s["visibility"]))
            .filter_map(|s|s["entries"].as_array_mut()).flatten()
            .find(|e|e["id"]==fill.entry_id && visible(&e["visibility"])).ok_or("Entry not available for creation")?;
        for (key,value) in fill.fields {
            if !visible(&entry["fieldVisibility"][&key]) {return Err("Cannot write a hidden field");}
            if entry["fields"].get(&key).is_some() && !blank(&entry["fields"][&key]) {return Err(EXISTS);}
            if !blank(&value) {entry["fields"][&key]=value;filled+=1;}
        }
    }
    let existing=doc["tags"].as_array_mut().ok_or(INVALID)?;
    for tag in input.tags {
        if tag.trim().is_empty() {return Err(INVALID);}
        if !existing.iter().any(|t|t==&tag) {existing.push(json!(tag));tags+=1;}
    }
    if profile+new_links.len()+new_sections.len()+new_entries.len()+filled+tags==0 {
        return Err("No new content supplied");
    }
    Ok(json!({"profileFieldsCreated":profile,"linksCreated":new_links,"sectionsCreated":new_sections,
        "entriesCreated":new_entries,"entryFieldsCreated":filled,"tagsCreated":tags}))
}
