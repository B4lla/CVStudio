CREATE TABLE documents(id TEXT PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision>0), body TEXT NOT NULL, updated_at TEXT NOT NULL, trashed INTEGER NOT NULL DEFAULT 0 CHECK(trashed IN(0,1)));
CREATE TABLE revisions(document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, revision INTEGER NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(document_id,revision));
CREATE INDEX documents_recent ON documents(trashed,updated_at DESC);
PRAGMA user_version=1;
