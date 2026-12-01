import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { paymentCheckouts } from "@/lib/db/payments-schema";
import { grokbots } from "@/lib/db/schema";
import { loadPublishedManifest } from "@/lib/manifest/load-published";
import { writeActionLog } from "@/lib/logs/write";
import { createManytalksClient, unwrapList } from "@/lib/manytalks/client";
import type { ManifestV1 } from "@/lib/types/manifest";
import { formatBrl } from "./catalog";

export async function applyPaidActions(manifest: ManifestV1, input: {
  conversationId: string;
  contactId: number | null;
  amount: string;
  customerName: string;
}) {
  const post = manifest.post_payment;
  if (!post.crm_enabled && !post.message_enabled) return;
  const { conversationId, contactId } = input;
  const client = createManytalksClient({
    base: manifest.manytalks.base_url, accountId: manifest.manytalks.account_id,
    token: manifest.manytalks.api_access_token,
  });
  if (post.crm_enabled) {
    if (post.labels_on_paid.length) {
      const current = unwrapList<string>(await client.getLabels(conversationId) as { payload?: string[] });
      const next = [...new Set([...current, ...post.labels_on_paid])].sort();
      if (next.length > current.length) await client.setLabels(conversationId, next);
    }
    if (post.kanban_stage_on_paid && manifest.kanban.pipeline_id && contactId) {
      await client.moveKanban(contactId, manifest.kanban.pipeline_id, {
        stage_id: post.kanban_stage_on_paid, position: 0,
      });
    }
  }
  if (post.message_enabled && post.message_template) {
    const content = post.message_template
      .replaceAll("{{nome}}", input.customerName).replaceAll("{{valor}}", input.amount);
    await client.sendMessage(conversationId, content);
  }
}

export async function processCheckoutPaidActions(checkoutId: string) {
  const db = getDb();
  const checkout = await db.select().from(paymentCheckouts).where(eq(paymentCheckouts.id, checkoutId)).get();
  if (checkout?.status !== "paid") return;
  const bot = await db.select({ enabled: grokbots.enabled }).from(grokbots).where(eq(grokbots.id, checkout.grokbotId)).get();
  if (!bot?.enabled) return;
  const manifest = await loadPublishedManifest(checkout.grokbotId);
  if (!manifest) return;
  await applyPaidActions(manifest, {
    conversationId: checkout.conversationId, contactId: checkout.contactId,
    amount: formatBrl(checkout.amountCents), customerName: "cliente",
  });
  await writeActionLog({
    grokbotId: checkout.grokbotId, conversationId: checkout.conversationId, kind: "payment_confirmed",
    payload: { provider: checkout.provider, checkout_id: checkout.id, amount_cents: checkout.amountCents },
  });
}
