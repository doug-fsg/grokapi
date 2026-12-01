import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { mercadoPagoSellers, paymentCheckouts } from "@/lib/db/payments-schema";
import { parseMinorUnits } from "./catalog";
import { mercadoPago, providerId } from "./mercado-pago";
import { recordPaid, reversePayment } from "./payment-events";
import { sellerAccess } from "./sellers";

type MercadoPagoPayment = {
  id?: number | string;
  collector_id?: number | string;
  currency_id?: string;
  external_reference?: string;
  live_mode?: boolean;
  transaction_amount?: number | string;
  transaction_amount_refunded?: number;
  status?: string;
  order?: { id?: string | number; type?: string };
};

export async function reconcileMercadoPago(input: { paymentId: string; grokbotId?: string; sellerId?: string }) {
  const { paymentId } = input;
  if (!providerId(paymentId)) return;
  const db = getDb();
  const botId = input.grokbotId || (input.sellerId ? (await db.select({ id: mercadoPagoSellers.grokbotId })
    .from(mercadoPagoSellers).where(eq(mercadoPagoSellers.sellerId, input.sellerId)).get())?.id : "");
  if (!botId) return;
  const seller = await sellerAccess(botId);
  const payment = await mercadoPago<MercadoPagoPayment>(`/v1/payments/${paymentId}`, { token: seller.token });
  if (!payment.external_reference || providerId(payment.id) !== paymentId ||
      providerId(payment.collector_id) !== seller.sellerId || payment.currency_id !== "BRL" ||
      payment.live_mode === false) return;
  const checkout = await db.select().from(paymentCheckouts).where(and(
    eq(paymentCheckouts.id, payment.external_reference), eq(paymentCheckouts.provider, "mercado_pago"),
    eq(paymentCheckouts.sellerId, seller.sellerId),
  )).get();
  if (!checkout || (input.grokbotId && input.grokbotId !== checkout.grokbotId) ||
      parseMinorUnits(String(payment.transaction_amount)) !== checkout.amountCents) return;
  if (!checkout.providerId) throw new Error("A preferência ainda não foi persistida.");
  if (payment.status === "approved") {
    const orderId = providerId(payment.order?.id);
    if (!orderId) throw new Error("O Mercado Pago ainda não informou o pedido do checkout.");
    const order = await mercadoPago<{ preference_id?: string }>(`/merchant_orders/${orderId}`, { token: seller.token });
    if (order.preference_id !== checkout.providerId) return;
    if (Number(payment.transaction_amount_refunded ?? 0) > 0) {
      await reversePayment(checkout, paymentId, "partially_refunded");
      return;
    }
    await recordPaid(checkout, paymentId);
  } else if (payment.status === "refunded" || payment.status === "charged_back") {
    await reversePayment(checkout, paymentId, payment.status);
  } else if (payment.status === "pending" || payment.status === "in_process" || payment.status === "authorized") {
    await db.update(paymentCheckouts).set({ status: "processing_payment", processorPaymentId: paymentId })
      .where(and(eq(paymentCheckouts.id, checkout.id), isNull(paymentCheckouts.paidAt)));
  } else if (checkout.processorPaymentId === paymentId) {
    await db.update(paymentCheckouts).set({ status: "open", processorPaymentId: null })
      .where(and(eq(paymentCheckouts.id, checkout.id), eq(paymentCheckouts.processorPaymentId, paymentId),
        isNull(paymentCheckouts.paidAt)));
  }
}

export async function reconcileAsaas(input: { grokbotId: string; checkoutId: string; reference?: string; status: string }) {
  const db = getDb();
  const checkout = await db.select().from(paymentCheckouts).where(and(
    eq(paymentCheckouts.grokbotId, input.grokbotId), eq(paymentCheckouts.provider, "asaas"),
    eq(paymentCheckouts.providerId, input.checkoutId),
  )).get();
  if (!checkout || (input.reference && input.reference !== checkout.id)) return;
  if (input.status === "PAID") {
    await recordPaid(checkout, input.checkoutId);
  } else if (input.status === "EXPIRED" || input.status === "CANCELED") {
    await db.update(paymentCheckouts).set({ status: input.status.toLowerCase() })
      .where(and(eq(paymentCheckouts.id, checkout.id), isNull(paymentCheckouts.paidAt)));
  }
}
