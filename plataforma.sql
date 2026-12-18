CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password TEXT NOT NULL, avatar TEXT NOT NULL DEFAULT '', verified_at INTEGER, accepted_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS account_sessions (
  key_hash TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL,
  absolute_expiry INTEGER, remember INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS account_appearance (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK(version > 0),
  data TEXT NOT NULL CHECK(json_valid(data))
);
CREATE INDEX IF NOT EXISTS sessions_profile ON account_sessions(profile_id);
CREATE TABLE IF NOT EXISTS oauth_attempts (
  key_hash TEXT PRIMARY KEY, provider TEXT NOT NULL, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_identities (
  provider TEXT NOT NULL, subject TEXT NOT NULL, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  PRIMARY KEY(provider,subject), UNIQUE(provider,profile_id)
);
CREATE TABLE IF NOT EXISTS account_links (
  key_hash TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK(purpose IN ('confirm','reset')), issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  UNIQUE(profile_id, purpose)
);
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, source_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL CHECK(json_valid(data)), updated_at INTEGER NOT NULL,
  UNIQUE(owner_id, source_id)
);
CREATE TRIGGER IF NOT EXISTS characters_inventory_weight_insert
BEFORE INSERT ON characters
WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.data, '$.inventory') AS item
  WHERE json_type(item.value, '$.weight') IS NOT 'integer' OR json_extract(item.value, '$.weight') NOT BETWEEN 0 AND 99999
)
BEGIN
  SELECT RAISE(ABORT, 'A carga por unidade deve ser um número inteiro não negativo.');
END;
CREATE TRIGGER IF NOT EXISTS characters_inventory_weight_update
BEFORE UPDATE OF data ON characters
WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.data, '$.inventory') AS item
  WHERE (json_type(item.value, '$.weight') IS NOT 'integer' OR json_extract(item.value, '$.weight') NOT BETWEEN 0 AND 99999)
    AND NOT EXISTS (
      SELECT 1 FROM json_each(OLD.data, '$.inventory') AS previous
      WHERE json_extract(previous.value, '$.id') IS json_extract(item.value, '$.id')
        AND json_type(previous.value, '$.weight') IS json_type(item.value, '$.weight')
        AND json_extract(previous.value, '$.weight') IS json_extract(item.value, '$.weight')
    )
)
BEGIN
  SELECT RAISE(ABORT, 'A carga por unidade deve ser um número inteiro não negativo.');
END;
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profiles(id), name TEXT NOT NULL, description TEXT NOT NULL,
  cover TEXT NOT NULL, capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 100), privacy TEXT NOT NULL CHECK(privacy IN ('private','public')),
  settings TEXT NOT NULL CHECK(json_valid(settings)), shared_notes TEXT NOT NULL DEFAULT '', secret_notes TEXT NOT NULL DEFAULT '',
  session_state TEXT NOT NULL DEFAULT 'idle', elapsed INTEGER NOT NULL DEFAULT 0, started_at INTEGER,
  archived INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE(owner_id, id)
);
CREATE TABLE IF NOT EXISTS campaign_members (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK(role IN ('master','player')),
  favorite INTEGER NOT NULL DEFAULT 0, joined_at INTEGER NOT NULL, PRIMARY KEY(campaign_id, profile_id)
);
CREATE INDEX IF NOT EXISTS membership_profile ON campaign_members(profile_id, campaign_id);
CREATE TABLE IF NOT EXISTS campaign_agents (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE, character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  sheet_id TEXT REFERENCES sheets(id), linked_at INTEGER NOT NULL, PRIMARY KEY(campaign_id, character_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS campaign_agent_sheet ON campaign_agents(sheet_id) WHERE sheet_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS campaign_agent_edit_grants (
  campaign_id TEXT NOT NULL, character_id TEXT NOT NULL, granted_at INTEGER NOT NULL,
  PRIMARY KEY(campaign_id,character_id),
  FOREIGN KEY(campaign_id,character_id) REFERENCES campaign_agents(campaign_id,character_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS campaign_agent_unique_character ON campaign_agents(character_id);
CREATE TABLE IF NOT EXISTS campaign_invites (
  id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id), key_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 100), uses INTEGER NOT NULL DEFAULT 0, revoked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS invites_campaign ON campaign_invites(campaign_id, created_at DESC);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE, kind TEXT NOT NULL, message TEXT NOT NULL,
  created_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open'
);
CREATE INDEX IF NOT EXISTS notices_profile ON notifications(profile_id, created_at DESC);
CREATE TABLE IF NOT EXISTS platform_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, campaign_id TEXT REFERENCES campaigns(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES profiles(id), character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  kind TEXT NOT NULL, detail TEXT NOT NULL CHECK(json_valid(detail)), private INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_campaign ON platform_audit(campaign_id, id DESC);
CREATE TABLE IF NOT EXISTS campaign_bridge (
  campaign_id TEXT PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL UNIQUE REFERENCES tables(id)
);
CREATE TABLE IF NOT EXISTS campaign_request_keys (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE, key TEXT NOT NULL, fingerprint TEXT NOT NULL,
  PRIMARY KEY(campaign_id,key)
);
CREATE TABLE IF NOT EXISTS legacy_campaign_imports (
  owner_id TEXT NOT NULL REFERENCES profiles(id), source_id TEXT NOT NULL, campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  PRIMARY KEY(owner_id,source_id)
);
CREATE TABLE IF NOT EXISTS encounter_undo (
  table_id TEXT NOT NULL REFERENCES tables(id), version INTEGER NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
  sheet_id TEXT REFERENCES sheets(id), sheet_version INTEGER, event_id TEXT, PRIMARY KEY(table_id, version)
);
CREATE TABLE IF NOT EXISTS campaign_threats (
  id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name TEXT NOT NULL, notes TEXT NOT NULL, hp INTEGER NOT NULL CHECK(hp BETWEEN 1 AND 999),
  agility INTEGER NOT NULL CHECK(agility BETWEEN 0 AND 20), bonus INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS campaign_threat_protections (
  threat_id TEXT PRIMARY KEY REFERENCES campaign_threats(id) ON DELETE CASCADE,
  data TEXT NOT NULL CHECK(json_valid(data))
);
CREATE TABLE IF NOT EXISTS threat_models (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)), image TEXT NOT NULL DEFAULT '', thumb TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0), archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)), updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS threat_models_owner ON threat_models(owner_id, archived, name COLLATE NOCASE);
CREATE TABLE IF NOT EXISTS campaign_creatures (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE, threat_id TEXT NOT NULL REFERENCES threat_models(id) ON DELETE CASCADE,
  PRIMARY KEY(campaign_id,threat_id)
);
CREATE TABLE IF NOT EXISTS threat_health_log (
  id INTEGER PRIMARY KEY, threat_id TEXT NOT NULL REFERENCES threat_models(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES profiles(id), version INTEGER NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)), at INTEGER NOT NULL,
  UNIQUE(threat_id,version)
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
CREATE TABLE IF NOT EXISTS legacy_threat_imports (id TEXT PRIMARY KEY);
