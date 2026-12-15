CREATE TABLE drafts(document_id TEXT PRIMARY KEY, base_revision INTEGER NOT NULL CHECK(base_revision>=0), body TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE export_records(id TEXT PRIMARY KEY, document_id TEXT NOT NULL, snapshot TEXT NOT NULL, visual_hash TEXT NOT NULL, ats_hash TEXT NOT NULL, folder TEXT NOT NULL, base TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN('pending','complete','failed')), created_at TEXT NOT NULL);
CREATE INDEX export_visual_hash ON export_records(visual_hash,status);
CREATE INDEX export_ats_hash ON export_records(ats_hash,status);
PRAGMA user_version=2;
