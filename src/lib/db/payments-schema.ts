import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { grokbots } from "./schema";

export const mercadoPagoApp = sqliteTable("mercado_pago_app", {
  id: text("id").primaryKey(),
  clientId: text("client_id").notNull(),
  ownerId: text("owner_id").notNull(),
  clientSecretEnc: text("client_secret_enc").notNull(),
  webhookSecretEnc: text("webhook_secret_enc").notNull(),
});

export const mercadoPagoSellers = sqliteTable("mercado_pago_sellers", {
  grokbotId: text("grokbot_id").primaryKey().references(() => grokbots.id, { onDelete: "cascade" }),
  sellerId: text("seller_id").notNull(),
  accessTokenEnc: text("access_token_enc").notNull(),
  refreshTokenEnc: text("refresh_token_enc").notNull(),
  expiresAt: integer("expires_at").notNull(),
  refreshLock: integer("refresh_lock"),
});

export const mercadoPagoInvites = sqliteTable("mercado_pago_invites", {
  grokbotId: text("grokbot_id").primaryKey().references(() => grokbots.id, { onDelete: "cascade" }),
  inviteHash: text("invite_hash").notNull().unique(),
  expiresAt: integer("expires_at").notNull(),
  stateHash: text("state_hash").unique(),
  stateExpiresAt: integer("state_expires_at"),
  verifierEnc: text("verifier_enc"),
  usedAt: integer("used_at"),
});

export const paymentCatalogs = sqliteTable("payment_catalogs", {
  grokbotId: text("grokbot_id").primaryKey().references(() => grokbots.id, { onDelete: "cascade" }),
  draftJson: text("draft_json").notNull(),
  asaasKeyEnc: text("asaas_key_enc"),
  asaasWebhookSecretEnc: text("asaas_webhook_secret_enc"),
  asaasSellerId: text("asaas_seller_id"),
});

export const paymentCheckouts = sqliteTable("payment_checkouts", {
  id: text("id").primaryKey(),
  grokbotId: text("grokbot_id").notNull().references(() => grokbots.id, { onDelete: "cascade" }),
  conversationId: text("conversation_id").notNull(),
  contactId: integer("contact_id"),
  provider: text("provider").notNull(),
  sellerId: text("seller_id").notNull(),
  offerId: text("offer_id").notNull(),
  offerName: text("offer_name").notNull(),
  amountCents: integer("amount_cents").notNull(),
  commissionCents: integer("commission_cents"),
  activeKey: text("active_key").notNull(),
  quoteHash: text("quote_hash").notNull(),
  expiresAt: integer("expires_at").notNull(),
  claimUntil: integer("claim_until").notNull(),
  providerId: text("provider_id"),
  checkoutUrl: text("checkout_url"),
  status: text("status").notNull().default("pending"),
  paidAt: integer("paid_at"),
  processorPaymentId: text("processor_payment_id"),
  sentAt: integer("sent_at"),
  sendClaimUntil: integer("send_claim_until"),
}, (table) => [
  uniqueIndex("payment_checkouts_active_idx").on(table.activeKey),
  uniqueIndex("payment_checkouts_provider_idx").on(table.provider, table.grokbotId, table.providerId),
  index("payment_checkouts_conversation_idx").on(table.grokbotId, table.conversationId, table.offerId),
]);
