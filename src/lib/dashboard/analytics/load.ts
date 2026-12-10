import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { paymentCheckouts } from "@/lib/db/payments-schema";
import { domainEvents, paymentEvents } from "@/lib/db/schema";
import { conversationsWithCharge } from "@/lib/dashboard/analytics/attended";
import { jsonParse } from "@/lib/utils";
import {
  dayKeyBr,
  daysInMonth,
  isoInMonth,
  type MonthKey,
} from "@/lib/dashboard/analytics/period";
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
  buildDailySeries,
  revenueByDayFromPaidRows,
} from "@/lib/dashboard/analytics/series";
import type { DashboardMonthNav } from "@/lib/dashboard/resolve-month";

export const ANALYTICS_DEFINITIONS = {
  attendedConversation:
    "Conversa com pelo menos uma resposta do assistente no período.",
  withCharge: "Atendidas no período que também têm cobrança ou checkout.",
  paidConversation: "Pagamento confirmado no período (sem duplicar o mesmo pagamento).",
  revenue: "Soma dos pagamentos confirmados com data no período.",
} as const;

export type ReliableDashboardAnalytics = {
  definitions: typeof ANALYTICS_DEFINITIONS;
  computedAt: string;
  period: DashboardMonthNav;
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
  timeline: ReturnType<typeof buildDailySeries>;
};

function firstTouchInMonth(
  events: { type: string; payloadJson: string; createdAt: string }[],
  monthKey: MonthKey,
): Map<string, string> {
  const inMonth = new Map<string, string>();
  for (const e of events) {
    if (e.type !== "message_handled" || !isoInMonth(e.createdAt, monthKey)) continue;
    const payload = jsonParse<{ conversationId?: string }>(e.payloadJson, {});
    const id = String(payload.conversationId ?? "").trim();
    if (!id) continue;
    const prev = inMonth.get(id);
    if (!prev || e.createdAt < prev) inMonth.set(id, e.createdAt);
  }
  return inMonth;
}

export async function loadReliableDashboardAnalytics(
  grokbotId: string,
  period: DashboardMonthNav,
): Promise<ReliableDashboardAnalytics> {
  const monthKey = period.monthKey;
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

  const payments = paymentRows as PaymentRow[];
  const monthPayments = payments.filter((p) => isoInMonth(p.createdAt, monthKey));
  const eventAsaasIds = payments.map((p) => p.asaasEventId);
  const eventFacts = summarizePaidFromEvents(monthPayments);
  const paidCheckouts = checkoutRows
    .filter((c) => c.paidAt != null && isoInMonth(new Date(c.paidAt).toISOString(), monthKey))
    .map((c) => ({
      id: c.id,
      conversationId: c.conversationId,
      amountCents: c.amountCents,
      paidAt: c.paidAt as number,
    }));
  const facts = mergeCheckoutPaid(eventFacts, paidCheckouts, eventAsaasIds);

  const firstHandledInMonth = firstTouchInMonth(eventRows, monthKey);
  const attendedIds = new Set(firstHandledInMonth.keys());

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

  const withCharge = conversationsWithCharge(attendedIds, chargeConvIds);
  const conversionPercent =
    attendedIds.size > 0
      ? Math.round((facts.paidConversations / attendedIds.size) * 1000) / 10
      : null;

  const dedupedPaid = dedupePaymentEvents(monthPayments).filter((r) => isPaidStatus(r.status));
  const paidRevenueByDay = revenueByDayFromPaidRows(dedupedPaid, isPaidStatus, dayKeyBr);
  for (const c of paidCheckouts) {
    if (checkoutCoveredByEvents(c.id, eventAsaasIds)) continue;
    const day = dayKeyBr(new Date(c.paidAt).toISOString());
    if (!day.startsWith(monthKey)) continue;
    const amt = c.amountCents / 100;
    paidRevenueByDay.set(day, (paidRevenueByDay.get(day) ?? 0) + amt);
  }

  const timeline = buildDailySeries({
    days: daysInMonth(monthKey),
    firstHandledAt: firstHandledInMonth,
    firstPaidAt: facts.firstPaidAtByConversation,
    paidRevenueByDay,
    dayOf: dayKeyBr,
  });

  let paymentsMissingConversation = 0;
  for (const row of monthPayments) {
    if (!row.conversationId?.trim()) paymentsMissingConversation += 1;
  }

  return {
    definitions: ANALYTICS_DEFINITIONS,
    computedAt: new Date().toISOString(),
    period,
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
    timeline,
  };
}