import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { paymentCheckouts } from "@/lib/db/payments-schema";
import { domainEvents, jobs, paymentEvents } from "@/lib/db/schema";
import { nowIso } from "@/lib/utils";

export type Checkout = typeof paymentCheckouts.$inferSelect;

export async function recordPaid(checkout: Checkout, paymentId: string) {
  const createdAt = nowIso();
  const { id, grokbotId, provider, conversationId, amountCents, commissionCents } = checkout;
  const payload = { checkout_id: id, payment_id: paymentId, amount_cents: amountCents, commission_cents: commissionCents };
  await getDb().transaction(async (tx) => {
    const [updated] = await tx.update(paymentCheckouts)
      .set({ status: "paid", paidAt: Date.now(), processorPaymentId: paymentId })
      .where(and(eq(paymentCheckouts.id, id), isNull(paymentCheckouts.paidAt)))
      .returning({ id: paymentCheckouts.id });
    if (!updated) return;
    await tx.insert(paymentEvents).values({
      id: crypto.randomUUID(), grokbotId, asaasEventId: `${provider}:checkout:${id}`,
      eventType: `${provider}.payment_paid`, paymentId, amount: (amountCents / 100).toFixed(2),
      status: "PAID", conversationId, payloadJson: JSON.stringify(payload), createdAt,
    });
    await tx.insert(domainEvents).values({
      id: crypto.randomUUID(), grokbotId, type: `payment.${provider}.paid`, payloadJson: JSON.stringify(payload), createdAt,
    });
    await tx.insert(jobs).values({
      id: crypto.randomUUID(), type: "process_checkout_paid_actions",
      payloadJson: JSON.stringify({ grokbotId, checkoutId: id }), runAt: createdAt, createdAt,
    });
  });
}

export async function reversePayment(checkout: Checkout, paymentId: string, status: string) {
  if (checkout.processorPaymentId !== paymentId || !checkout.paidAt) return;
  await getDb().transaction(async (tx) => {
    await tx.update(paymentCheckouts).set({ status }).where(eq(paymentCheckouts.id, checkout.id));
    await tx.update(paymentEvents).set({ status: status.toUpperCase() })
      .where(eq(paymentEvents.asaasEventId, `${checkout.provider}:checkout:${checkout.id}`));
  });
}
