CREATE TABLE IF NOT EXISTS mercado_pago_app (
  id TEXT PRIMARY KEY NOT NULL, client_id TEXT NOT NULL, owner_id TEXT NOT NULL,
  client_secret_enc TEXT NOT NULL, webhook_secret_enc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mercado_pago_sellers (
  grokbot_id TEXT PRIMARY KEY NOT NULL REFERENCES grokbots(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL, access_token_enc TEXT NOT NULL, refresh_token_enc TEXT NOT NULL,
  expires_at INTEGER NOT NULL, refresh_lock INTEGER
);

CREATE TABLE IF NOT EXISTS mercado_pago_invites (
  grokbot_id TEXT PRIMARY KEY NOT NULL REFERENCES grokbots(id) ON DELETE CASCADE,
  invite_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL,
  state_hash TEXT UNIQUE, state_expires_at INTEGER, verifier_enc TEXT, used_at INTEGER
);

CREATE TABLE IF NOT EXISTS payment_catalogs (
  grokbot_id TEXT PRIMARY KEY NOT NULL REFERENCES grokbots(id) ON DELETE CASCADE,
  draft_json TEXT NOT NULL, asaas_key_enc TEXT, asaas_webhook_secret_enc TEXT, asaas_seller_id TEXT
);

CREATE TABLE IF NOT EXISTS payment_checkouts (
  id TEXT PRIMARY KEY NOT NULL, grokbot_id TEXT NOT NULL REFERENCES grokbots(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL, contact_id INTEGER, provider TEXT NOT NULL, seller_id TEXT NOT NULL,
  offer_id TEXT NOT NULL, offer_name TEXT NOT NULL, amount_cents INTEGER NOT NULL,
  commission_cents INTEGER, active_key TEXT NOT NULL, quote_hash TEXT NOT NULL, expires_at INTEGER NOT NULL,
  claim_until INTEGER NOT NULL, provider_id TEXT, checkout_url TEXT, status TEXT NOT NULL DEFAULT 'pending',
  paid_at INTEGER, processor_payment_id TEXT, sent_at INTEGER, send_claim_until INTEGER
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_checkouts_active_idx ON payment_checkouts(active_key);
CREATE UNIQUE INDEX IF NOT EXISTS payment_checkouts_provider_idx ON payment_checkouts(provider,grokbot_id,provider_id);
CREATE INDEX IF NOT EXISTS payment_checkouts_conversation_idx ON payment_checkouts(grokbot_id,conversation_id,offer_id);
