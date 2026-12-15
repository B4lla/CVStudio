CREATE TABLE mcp_edit_grants (
    document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
    grant_id TEXT NOT NULL UNIQUE,
    verifier TEXT NOT NULL CHECK(length(verifier)=64)
);
PRAGMA user_version=5;
