ALTER TABLE conversation_states ADD COLUMN conv_status TEXT;
ALTER TABLE conversation_states ADD COLUMN kanban_stage TEXT;
ALTER TABLE conversation_states ADD COLUMN labels_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE conversation_states ADD COLUMN inbox_id INTEGER;
ALTER TABLE conversation_states ADD COLUMN assignee_name TEXT;