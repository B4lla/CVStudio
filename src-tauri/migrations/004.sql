-- Old trash entries have no known deletion date: deliberately leave them untracked.
CREATE TABLE trash_dates(document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE, trashed_at TEXT NOT NULL);
CREATE INDEX trash_dates_age ON trash_dates(trashed_at);
PRAGMA user_version=4;
