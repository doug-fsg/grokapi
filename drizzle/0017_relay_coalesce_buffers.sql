CREATE TABLE IF NOT EXISTS relay_coalesce_buffers (
  id TEXT PRIMARY KEY NOT NULL,
  grokbot_id TEXT NOT NULL REFERENCES grokbots(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL,
  flush_at TEXT NOT NULL,
  draft_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS relay_coalesce_flush_idx ON relay_coalesce_buffers (flush_at);