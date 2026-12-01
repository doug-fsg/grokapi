import { eq } from "drizzle-orm";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { paymentCatalogs } from "@/lib/db/payments-schema";
import { grokbotsSecrets } from "@/lib/db/schema";
import { asaasWallet } from "./asaas-checkout";
import { catalogSchema, emptyCatalog, grossCommission, type PaymentCatalogDraft, type PublishedPayments } from "./catalog";
import { getMarketplace } from "./marketplace";
import { paymentUrl } from "./mercado-pago";
import { getSeller } from "./sellers";

export async function getPaymentSettings(grokbotId: string) {
  return getDb().select().from(paymentCatalogs).where(eq(paymentCatalogs.grokbotId, grokbotId)).get();
}

function catalogFrom(settings: NonNullable<Awaited<ReturnType<typeof getPaymentSettings>>>) {
  return catalogSchema.parse(JSON.parse(settings.draftJson));
}

export async function paymentSettingsView(grokbotId: string) {
  const [settings, app, seller] = await Promise.all([
    getPaymentSettings(grokbotId), getMarketplace(), getSeller(grokbotId),
  ]);
  return {
    draft: settings ? catalogFrom(settings) : emptyCatalog,
    managed: Boolean(settings),
    marketplace_connected: Boolean(app),
    seller_id: seller?.sellerId ?? null,
    seller_expires_at: seller ? new Date(seller.expiresAt).toISOString() : null,
    asaas_key_configured: Boolean(settings?.asaasKeyEnc),
    asaas_webhook_configured: Boolean(settings?.asaasWebhookSecretEnc),
  };
}

export async function savePaymentSettings(grokbotId: string, draft: PaymentCatalogDraft, secrets: {
  asaasApiKey?: string;
  asaasWebhookSecret?: string;
}) {
  const db = getDb();
  const existing = await getPaymentSettings(grokbotId);
  const values = {
    draftJson: JSON.stringify(draft),
    asaasKeyEnc: existing?.asaasKeyEnc ?? null,
    asaasWebhookSecretEnc: secrets.asaasWebhookSecret
      ? encryptSecret(secrets.asaasWebhookSecret)
      : existing?.asaasWebhookSecretEnc ?? null,
    asaasSellerId: existing?.asaasSellerId ?? null,
  };
  if (draft.provider === "asaas") {
    const legacy = values.asaasKeyEnc ? undefined : await db.select({ key: grokbotsSecrets.asaasApiKeyEnc })
      .from(grokbotsSecrets).where(eq(grokbotsSecrets.grokbotId, grokbotId)).get();
    const key = secrets.asaasApiKey || decryptSecret(values.asaasKeyEnc ?? legacy?.key);
    if (!key) throw new Error("Informe a chave do Asaas.");
    const current = existing ? catalogFrom(existing) : null;
    if (secrets.asaasApiKey || !values.asaasSellerId || current?.asaas_environment !== draft.asaas_environment) {
      values.asaasSellerId = await asaasWallet(draft.asaas_environment, key);
      values.asaasKeyEnc = encryptSecret(key);
    }
    if (values.asaasSellerId === draft.asaas_wallet_id) {
      throw new Error("Use o Wallet ID da conta que recebe a comissão.");
    }
  }
  await db.insert(paymentCatalogs).values({ grokbotId, ...values })
    .onConflictDoUpdate({ target: paymentCatalogs.grokbotId, set: values });
}

export async function compilePayments(grokbotId: string, publish: boolean): Promise<PublishedPayments | undefined> {
  const settings = await getPaymentSettings(grokbotId);
  if (!settings) return undefined;
  const draft = catalogFrom(settings);
  if (draft.provider === "disabled") return { provider: "disabled", offers: [] };
  if (publish && !draft.offers.length) throw new Error("Cadastre pelo menos um produto no modal Pagamentos.");
  if (publish) paymentUrl("/");
  const offers = draft.offers.map((offer) => ({
    ...offer,
    commission_cents: draft.provider === "mercado_pago" || offer.split.type === "fixed"
      ? grossCommission(offer) : null,
  }));
  if (draft.provider === "mercado_pago") {
    const [app, seller] = await Promise.all([getMarketplace(), getSeller(grokbotId)]);
    if (publish && (!app || !seller)) throw new Error("Vincule a aplicação e a conta vendedora do Mercado Pago antes de publicar.");
    return {
      provider: draft.provider,
      offers,
      commission_base: "gross",
      settlement: app && seller ? { seller_id: seller.sellerId, app_id: app.clientId } : undefined,
    };
  }
  const ready = Boolean(settings.asaasKeyEnc && settings.asaasWebhookSecretEnc &&
    settings.asaasSellerId && draft.asaas_wallet_id);
  if (publish && !ready) throw new Error("Preencha a chave, o Wallet ID do split e o token de webhook do Asaas.");
  return {
    provider: draft.provider,
    offers,
    commission_base: "net",
    settlement: ready ? {
      environment: draft.asaas_environment, wallet_id: draft.asaas_wallet_id, seller_id: settings.asaasSellerId!,
    } : undefined,
  };
}
