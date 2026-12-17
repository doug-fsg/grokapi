DROP TABLE IF EXISTS catalog_fts;
DROP TABLE IF EXISTS catalog_published;
DROP TABLE IF EXISTS catalog_synonyms;
DROP TABLE IF EXISTS catalog_items;
DROP TABLE IF EXISTS catalogs;

ALTER TABLE conversation_states DROP COLUMN session_json;