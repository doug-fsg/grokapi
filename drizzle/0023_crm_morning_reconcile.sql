ALTER TABLE crm_leads ADD COLUMN last_message_at TEXT;
ALTER TABLE crm_leads ADD COLUMN last_message_from TEXT;
ALTER TABLE crm_leads ADD COLUMN crm_updated_at TEXT;

UPDATE crm_leads SET last_message_at = last_interaction_at WHERE last_message_at IS NULL;