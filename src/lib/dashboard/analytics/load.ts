import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { paymentCheckouts } from "@/lib/db/payments-schema";
import { domainEvents, paymentEvents } from "@/lib/db/schema";
import { indexAttendedConversations, conversationsWithCharge } from "@/lib/dashboard/analytics/attended";
import {
  checkoutCoveredByEvents,
  dedupePaymentEvents,
  isPaidStatus,
  mergeCheckoutPaid,
  summarizePaidFromEvents,
  ticketMedioFromFacts,
  type PaymentRow,
} from "@/lib/dashboard/analytics/payment-truth";
import {
  buildWeeklySeries,
  lastNWeekStarts,
  revenueByWeekFromPaidRows,
  weekStartUtc,
} from "@/lib/dashboard/analytics/series";

export const ANALYTICS_DEFINITIONS = {
  attendedConversation:
    "Conversa distinta em que a IA enviou pelo menos uma resposta (evento message_handled).",
  withCharge:
    "Subconjunto das atendidas com cobrança ou checkout criado (payment_checkouts ou evento de pagamento na conversa).",
  paidConversation:
    "Conversa distinta com pagamento confirmado (status RECEIVED, CONFIRMED ou PAID), sem duplicar o mesmo paymentId.",
  revenue:
    "Soma dos valores dos pagamentos confirmados (um valor por paymentId/evento Asaas; checkouts do catálogo entram se ainda não houver evento espelho).",
  conversionAttendedToPaid: "Pagas ÷ atendidas (mesmo universo de conversas no período).",
  weeklyAttended: "Semana da primeira resposta da IA na conversa (UTC, semana começa na segunda).",
  weeklyPaid: "Semana do primeiro pagamento confirmado na conversa.",
  weeklyRevenue: "Soma dos pagamentos confirmados pela data do evento na semana.",
} as const;

export type ReliableDashboardAnalytics = {
  definitions: typeof ANALYTICS_DEFINITIONS;
  computedAt: string;
  summary: {
    attended: number;
    withCharge: number;
    paidConversations: number;
    revenue: number;
    ticketMedio: number;
    conversionPercent: number | null;
  };
  quality: {
    orphanPaidPayments: number;
    paymentsMissingConversation: number;
  };
  weekly: ReturnType<typeof buildWeeklySeries>;
};

export async function loadReliableDashboardAnalytics(
  grokbotId: string,
  options?: { weeks?: number },
): Promise<ReliableDashboardAnalytics> {
  const weeks = options?.weeks ?? 12;
  const db = getDb();

  const [eventRows, paymentRows, checkoutRows] = await Promise.all([
    db
      .select({
        type: domainEvents.type,
        payloadJson: domainEvents.payloadJson,
        createdAt: domainEvents.createdAt,
      })
      .from(domainEvents)
      .where(eq(domainEvents.grokbotId, grokbotId)),
    db
      .select({
        asaasEventId: paymentEvents.asaasEventId,
        paymentId: paymentEvents.paymentId,
        status: paymentEvents.status,
        amount: paymentEvents.amount,
        conversationId: paymentEvents.conversationId,
        createdAt: paymentEvents.createdAt,
      })
      .from(paymentEvents)
      .where(eq(paymentEvents.grokbotId, grokbotId)),
    db
      .select({
        id: paymentCheckouts.id,
        conversationId: paymentCheckouts.conversationId,
        amountCents: paymentCheckouts.amountCents,
        paidAt: paymentCheckouts.paidAt,
      })
      .from(paymentCheckouts)
      .where(
        and(eq(paymentCheckouts.grokbotId, grokbotId), isNotNull(paymentCheckouts.paidAt)),
      ),
  ]);

  const firstHandledAt = indexAttendedConversations(eventRows);
  const attendedIds = new Set(firstHandledAt.keys());

  const chargeConvIds = new Set<string>();
  for (const row of paymentRows) {
    const cid = row.conversationId?.trim();
    if (cid) chargeConvIds.add(cid);
  }
  const allCheckouts = await db
    .select({ conversationId: paymentCheckouts.conversationId })
    .from(paymentCheckouts)
    .where(eq(paymentCheckouts.grokbotId, grokbotId));
  for (const row of allCheckouts) {
    const cid = row.conversationId?.trim();
    if (cid) chargeConvIds.add(cid);
  }

  const payments = paymentRows as PaymentRow[];
  const eventAsaasIds = payments.map((p) => p.asaasEventId);
  const eventFacts = summarizePaidFromEvents(payments);
  const paidCheckouts = checkoutRows
    .filter((c) => c.paidAt != null)
    .map((c) => ({
      id: c.id,
      conversationId: c.conversationId,
      amountCents: c.amountCents,
      paidAt: c.paidAt as number,
    }));
  const facts = mergeCheckoutPaid(eventFacts, paidCheckouts, eventAsaasIds);

  const withCharge = conversationsWithCharge(attendedIds, chargeConvIds);
  const conversionPercent =
    attendedIds.size > 0
      ? Math.round((facts.paidConversations / attendedIds.size) * 1000) / 10
      : null;

  const dedupedPaid = dedupePaymentEvents(payments).filter((r) => isPaidStatus(r.status));
  const paidEventsInWeek = revenueByWeekFromPaidRows(dedupedPaid, isPaidStatus);
  for (const c of paidCheckouts) {
    if (checkoutCoveredByEvents(c.id, eventAsaasIds)) continue;
    const w = weekStartUtc(new Date(c.paidAt).toISOString());
    if (!w) continue;
    const amt = c.amountCents / 100;
    paidEventsInWeek.set(w, (paidEventsInWeek.get(w) ?? 0) + amt);
  }

  const weekly = buildWeeklySeries({
    weekStarts: lastNWeekStarts(weeks),
    firstHandledAt,
    firstPaidAt: facts.firstPaidAtByConversation,
    paidEventsInWeek,
  });

  let paymentsMissingConversation = 0;
  for (const row of payments) {
    if (!row.conversationId?.trim()) paymentsMissingConversation += 1;
  }

  return {
    definitions: ANALYTICS_DEFINITIONS,
    computedAt: new Date().toISOString(),
    summary: {
      attended: attendedIds.size,
      withCharge,
      paidConversations: facts.paidConversations,
      revenue: facts.revenue,
      ticketMedio: ticketMedioFromFacts(facts),
      conversionPercent,
    },
    quality: {
      orphanPaidPayments: facts.orphanPaidPayments,
      paymentsMissingConversation,
    },
    weekly,
  };
}