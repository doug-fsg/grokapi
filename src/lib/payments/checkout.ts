import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { paymentCheckouts } from "@/lib/db/payments-schema";
import { grokbots } from "@/lib/db/schema";
import { createManytalksClient } from "@/lib/manytalks/client";
import type { ManifestV1 } from "@/lib/types/manifest";
import { formatBrl, type PublishedPayments } from "./catalog";
import { CHECKOUT_MINUTES, createProviderCheckout } from "./provider-checkout";

export const checkoutArguments = z.object({
  offer_id: z.string().uuid(),
  manifest_version: z.number().int().positive(),
}).strict();
export const statusArguments = z.object({ offer_id: z.string().uuid() }).strict();

type Checkout = typeof paymentCheckouts.$inferSelect;
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export async function assertCurrentPublication(grokbotId: string, version: number) {
  const bot = await getDb().select({ enabled: grokbots.enabled, version: grokbots.manifestVersion })
    .from(grokbots).where(eq(grokbots.id, grokbotId)).get();
  if (!bot?.enabled || bot.version !== version) {
    throw new Error("Configuração alterada ou agente pausado. Consulte novamente o manifesto publicado.");
  }
}

function conversationKey(value: string | number) {
  const key = String(value);
  if (!/^[1-9]\d{0,14}$/.test(key)) throw new Error("Informe o display_id da conversa ManyTalks.");
  return key;
}

async function createOrReuse(
  grokbotId: string,
  conversationId: string,
  contactId: number | null,
  payments: PublishedPayments,
  offer: PublishedPayments["offers"][number],
): Promise<Checkout> {
  const db = getDb();
  const activeKey = digest([grokbotId, conversationId, offer.id]);
  const quoteHash = digest([payments.provider, payments.settlement, offer]);
  const now = Date.now();
  const existing = await db.select().from(paymentCheckouts).where(eq(paymentCheckouts.activeKey, activeKey)).get();
  if (existing && (existing.paidAt || existing.status === "processing_payment")) {
    throw new Error("Já há um pagamento confirmado ou em processamento para esta oferta nesta conversa. Consulte payment_status.");
  }
  if (existing?.checkoutUrl && existing.expiresAt > now && existing.status === "open") {
    if (existing.quoteHash !== quoteHash) {
      throw new Error("Esta conversa tem um link ainda válido com condições anteriores. Aguarde o vencimento antes de emitir outro.");
    }
    return existing;
  }
  if (existing && existing.claimUntil > now) throw new Error("A emissão do checkout está em andamento.");
  if (existing) {
    await db.update(paymentCheckouts).set({ activeKey: existing.id })
      .where(and(eq(paymentCheckouts.activeKey, activeKey), eq(paymentCheckouts.id, existing.id),
        eq(paymentCheckouts.status, existing.status), isNull(paymentCheckouts.paidAt)));
  }
  const id = randomUUID();
  const expiresAt = now + CHECKOUT_MINUTES * 60_000;
  const [claimed] = await db.insert(paymentCheckouts).values({
    id, grokbotId, conversationId, contactId, activeKey, quoteHash, expiresAt,
    claimUntil: now + 45_000, status: "creating", provider: payments.provider,
    sellerId: payments.settlement!.seller_id, offerId: offer.id, offerName: offer.name,
    amountCents: offer.amount_cents,
    commissionCents: offer.commission_cents,
  }).onConflictDoNothing().returning({ id: paymentCheckouts.id });
  if (!claimed) throw new Error("A emissão do checkout está em andamento.");
  try {
    const checkout = await createProviderCheckout({ grokbotId, payments, offer, reference: id, expiresAt });
    const [saved] = await db.update(paymentCheckouts).set({
      providerId: checkout.providerId, checkoutUrl: checkout.url, claimUntil: 0, status: "open",
    }).where(and(eq(paymentCheckouts.id, id), eq(paymentCheckouts.activeKey, activeKey))).returning();
    if (!saved) throw new Error("A emissão do checkout expirou. Solicite um novo link.");
    return saved;
  } catch (err) {
    await db.update(paymentCheckouts).set({ status: "failed", activeKey: id, claimUntil: 0 })
      .where(and(eq(paymentCheckouts.id, id), eq(paymentCheckouts.status, "creating")));
    throw err;
  }
}

export async function sendPaymentCheckout(manifest: ManifestV1, displayId: string | number, args: unknown) {
  const input = checkoutArguments.safeParse(args);
  if (!input.success) throw new Error("Use somente offer_id e manifest_version da publicação atual.");
  const conversationId = conversationKey(displayId);
  const grokbotId = manifest.grokbot.id;
  if (manifest.manifest_version !== input.data.manifest_version) {
    throw new Error("Configuração alterada. Consulte novamente o manifesto publicado.");
  }
  await assertCurrentPublication(grokbotId, input.data.manifest_version);
  const payments = manifest.payments;
  const offer = payments?.offers.find((entry) => entry.id === input.data.offer_id);
  if (!manifest.tools_policy.send_reply || !payments?.settlement || payments.provider === "disabled" || !offer) {
    throw new Error("Oferta indisponível no catálogo publicado.");
  }
  const client = createManytalksClient({
    base: manifest.manytalks.base_url, accountId: manifest.manytalks.account_id,
    token: manifest.manytalks.api_access_token,
  });
  const raw = await client.getConversation(conversationId);
  const conversation = (raw.payload ?? raw) as { inbox_id?: number; contact_id?: number; meta?: { sender?: { id?: number } } };
  if (!manifest.manytalks.enabled_inbox_ids.includes(Number(conversation.inbox_id))) {
    throw new Error("A conversa está fora das inboxes publicadas.");
  }
  const rawContactId = Number(conversation.contact_id ?? conversation.meta?.sender?.id);
  const contactId = Number.isSafeInteger(rawContactId) && rawContactId > 0 ? rawContactId : null;
  const checkout = await createOrReuse(grokbotId, conversationId, contactId, payments, offer);
  const result = {
    checkout_id: checkout.id, product: checkout.offerName, amount_cents: checkout.amountCents,
    url: checkout.checkoutUrl, expires_at: new Date(checkout.expiresAt).toISOString(), sent: true,
  };
  if (checkout.sentAt) return { ...result, already_sent: true };
  await assertCurrentPublication(grokbotId, input.data.manifest_version);
  const db = getDb();
  const now = Date.now();
  const claim = now + 60_000;
  const [sending] = await db.update(paymentCheckouts).set({ sendClaimUntil: claim })
    .where(and(eq(paymentCheckouts.id, checkout.id), eq(paymentCheckouts.status, "open"),
      isNull(paymentCheckouts.sentAt), or(isNull(paymentCheckouts.sendClaimUntil), lt(paymentCheckouts.sendClaimUntil, now))))
    .returning({ id: paymentCheckouts.id });
  if (!sending) throw new Error("O envio da cobrança já está em andamento. Consulte payment_status.");
  try {
    await client.sendMessage(conversationId, `Pagamento de ${checkout.offerName} — ${formatBrl(checkout.amountCents)}\n${checkout.checkoutUrl}`);
    const { resolvePendingTurn } = await import("@/lib/runtime/pending-relay-turn");
    await resolvePendingTurn(grokbotId, String(conversationId), "checkout");
  } catch {
    await db.update(paymentCheckouts).set({ sendClaimUntil: null })
      .where(and(eq(paymentCheckouts.id, checkout.id), eq(paymentCheckouts.sendClaimUntil, claim)));
    throw new Error("O ManyTalks não confirmou o envio. O checkout foi preservado para nova tentativa.");
  }
  await db.update(paymentCheckouts).set({ sentAt: Date.now(), sendClaimUntil: null })
    .where(and(eq(paymentCheckouts.id, checkout.id), eq(paymentCheckouts.sendClaimUntil, claim)));
  return { ...result, already_sent: false };
}

export async function paymentStatus(grokbotId: string, displayId: string | number, args: unknown) {
  const input = statusArguments.safeParse(args);
  if (!input.success) throw new Error("Use somente o offer_id do catálogo.");
  const summary = await getDb().select({
    checkout_id: paymentCheckouts.id, product: paymentCheckouts.offerName, amount_cents: paymentCheckouts.amountCents,
    status: paymentCheckouts.status, paidAt: paymentCheckouts.paidAt, sentAt: paymentCheckouts.sentAt,
    expiresAt: paymentCheckouts.expiresAt,
  }).from(paymentCheckouts).where(and(eq(paymentCheckouts.grokbotId, grokbotId),
    eq(paymentCheckouts.conversationId, conversationKey(displayId)),
    eq(paymentCheckouts.offerId, input.data.offer_id)))
    .orderBy(desc(paymentCheckouts.paidAt), desc(paymentCheckouts.expiresAt)).get();
  if (!summary) return { status: "not_found" };
  const { paidAt, sentAt, expiresAt, status, ...details } = summary;
  return {
    ...details,
    status: status === "open" && expiresAt <= Date.now() ? "expired" : status,
    paid_at: paidAt ? new Date(paidAt).toISOString() : null,
    sent: Boolean(sentAt),
  };
}
