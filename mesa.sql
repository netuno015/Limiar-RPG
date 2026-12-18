-- As tabelas de referência já existem no esquema principal para manter os vínculos antigos.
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

CREATE TABLE IF NOT EXISTS encounter_undo (
  table_id TEXT NOT NULL REFERENCES tables(id), version INTEGER NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
  sheet_id TEXT REFERENCES sheets(id), sheet_version INTEGER, event_id TEXT, PRIMARY KEY(table_id, version)
);
CREATE TABLE IF NOT EXISTS threat_revelations (
  id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  data TEXT NOT NULL CHECK(json_valid(data)), image TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS threat_revelations_campaign ON threat_revelations(campaign_id,at DESC);
CREATE TABLE IF NOT EXISTS encounter_creature_media (
  id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL, model_version INTEGER NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
  UNIQUE(campaign_id,source_id,model_version)
);
CREATE TABLE IF NOT EXISTS threat_presence_checks (
  id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  instance_id TEXT NOT NULL, sheet_id TEXT NOT NULL REFERENCES sheets(id), character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, data TEXT NOT NULL CHECK(json_valid(data)),
  state TEXT NOT NULL CHECK(state IN ('pending','immune','resolved','declined')), result TEXT CHECK(result IS NULL OR json_valid(result)), at INTEGER NOT NULL,
  UNIQUE(instance_id,sheet_id)
);
CREATE INDEX IF NOT EXISTS threat_presence_audience ON threat_presence_checks(campaign_id,owner_id,at DESC);

-- Evita decodificar as fichas e seus anexos em cada atualização de turno.
CREATE TABLE IF NOT EXISTS sheet_projections (
  sheet_id TEXT PRIMARY KEY REFERENCES sheets(id) ON DELETE CASCADE,
  character_version INTEGER NOT NULL
);

UPDATE sheets SET version=version+1, data=json_set(data,'$.progress.level',1,'$.progress.nex',5,'$.progress.pd',1)
WHERE json_extract(data,'$.progress.level')=0;
