CREATE TABLE profiles(slot INTEGER PRIMARY KEY CHECK(slot=1), body TEXT NOT NULL, updated_at TEXT NOT NULL);
PRAGMA user_version=3;
