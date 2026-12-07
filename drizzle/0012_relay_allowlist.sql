CREATE TABLE IF NOT EXISTS grokbot_relay_allowlist (
  id TEXT PRIMARY KEY NOT NULL,
  grokbot_id TEXT NOT NULL REFERENCES grokbots(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL,
  contact_id INTEGER,
  label TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS grokbot_relay_allowlist_bot_conv_uniq ON grokbot_relay_allowlist (grokbot_id, conversation_id);
CREATE INDEX IF NOT EXISTS grokbot_relay_allowlist_bot_contact_idx ON grokbot_relay_allowlist (grokbot_id, contact_id);