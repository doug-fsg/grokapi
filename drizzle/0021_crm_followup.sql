CREATE TABLE IF NOT EXISTS crm_leads (
  id TEXT PRIMARY KEY NOT NULL,
  grokbot_id TEXT NOT NULL REFERENCES grokbots(id) ON DELETE CASCADE,
  name TEXT,
  whatsapp TEXT,
  confidence TEXT,
  branch TEXT,
  city TEXT,
  lead_type TEXT,
  status TEXT,
  temperature TEXT,
  first_contact_at TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  contact_id INTEGER,
  followup_attempts INTEGER NOT NULL DEFAULT 0,
  next_followup_at TEXT,
  last_interaction_at TEXT NOT NULL,
  summary_notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_leads_bot_conv_uniq ON crm_leads(grokbot_id, conversation_id);
CREATE INDEX IF NOT EXISTS crm_leads_bot_contact_idx ON crm_leads(grokbot_id, contact_id);
CREATE INDEX IF NOT EXISTS crm_leads_bot_next_followup_idx ON crm_leads(grokbot_id, next_followup_at);

CREATE TABLE IF NOT EXISTS crm_lead_actions (
  id TEXT PRIMARY KEY NOT NULL,
  grokbot_id TEXT NOT NULL REFERENCES grokbots(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL REFERENCES crm_leads(id) ON DELETE CASCADE,
  action_at TEXT NOT NULL,
  tipo TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  lead_name TEXT,
  initiated_by TEXT NOT NULL,
  what_done TEXT NOT NULL,
  outcome TEXT,
  next_step TEXT,
  markers_json TEXT NOT NULL DEFAULT '[]'
);

CREATE INDEX IF NOT EXISTS crm_lead_actions_bot_at_idx ON crm_lead_actions(grokbot_id, action_at);
CREATE INDEX IF NOT EXISTS crm_lead_actions_lead_idx ON crm_lead_actions(lead_id, action_at);