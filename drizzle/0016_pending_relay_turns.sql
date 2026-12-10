CREATE TABLE IF NOT EXISTS pending_relay_turns (
  id TEXT PRIMARY KEY NOT NULL,
  grokbot_id TEXT NOT NULL REFERENCES grokbots(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL,
  inbound_message_id TEXT NOT NULL,
  contact_id INTEGER,
  contact_name TEXT,
  inbox_id INTEGER,
  content_preview TEXT,
  forwarded_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  nudge_count INTEGER NOT NULL DEFAULT 0,
  next_nudge_at TEXT,
  last_nudge_at TEXT
);

CREATE INDEX IF NOT EXISTS pending_relay_turns_due_idx
  ON pending_relay_turns (status, next_nudge_at);
