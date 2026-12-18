PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 3000;

CREATE TABLE IF NOT EXISTS tables (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  master_hash TEXT NOT NULL,
  invite_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sheets (
  id TEXT PRIMARY KEY,
  table_id TEXT NOT NULL REFERENCES tables(id),
  owner_hash TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  data TEXT NOT NULL CHECK (json_valid(data)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS sheets_table ON sheets(table_id);
CREATE TABLE IF NOT EXISTS sheet_events (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  sheet_id TEXT NOT NULL REFERENCES sheets(id),
  actor_id TEXT NOT NULL,
  type TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS events_sheet_sequence ON sheet_events(sheet_id, sequence DESC);
CREATE TABLE IF NOT EXISTS request_keys (
  sheet_id TEXT NOT NULL REFERENCES sheets(id),
  key TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  PRIMARY KEY (sheet_id, key)
);
CREATE TABLE IF NOT EXISTS post_keys (
  scope TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  result TEXT NOT NULL CHECK (json_valid(result)),
  PRIMARY KEY (scope, key_hash)
);
CREATE TABLE IF NOT EXISTS server_secrets (
  name TEXT PRIMARY KEY,
  secret TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS outbox (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  table_id TEXT NOT NULL REFERENCES tables(id),
  sheet_id TEXT NOT NULL REFERENCES sheets(id),
  event TEXT NOT NULL,
  version INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS outbox_pending ON outbox(sequence) WHERE published_at IS NULL;

CREATE TABLE IF NOT EXISTS table_controls (
  table_id TEXT PRIMARY KEY REFERENCES tables(id),
  key_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS encounters (
  table_id TEXT PRIMARY KEY REFERENCES tables(id),
  version INTEGER NOT NULL CHECK (version > 0),
  data TEXT NOT NULL CHECK (json_valid(data))
);
CREATE TABLE IF NOT EXISTS encounter_events (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  table_id TEXT NOT NULL REFERENCES tables(id),
  version INTEGER NOT NULL,
  message TEXT NOT NULL,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (table_id, version)
);
CREATE INDEX IF NOT EXISTS encounters_outbox ON encounter_events(sequence) WHERE published_at IS NULL;

CREATE TABLE IF NOT EXISTS table_rolls (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  table_id TEXT NOT NULL REFERENCES tables(id),
  sheet_id TEXT NOT NULL REFERENCES sheets(id),
  agent TEXT NOT NULL,
  label TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS table_rolls_history ON table_rolls(table_id, sequence DESC);

CREATE TABLE IF NOT EXISTS applied_damage (
  roll_id INTEGER NOT NULL REFERENCES table_rolls(sequence),
  participant_id TEXT NOT NULL,
  PRIMARY KEY (roll_id, participant_id)
);
