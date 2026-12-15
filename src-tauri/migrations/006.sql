-- Existing grants were issued for text-only editing; require explicit reauthorization.
DELETE FROM mcp_edit_grants;
PRAGMA user_version=6;
