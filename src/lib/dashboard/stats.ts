import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { paymentCheckouts } from "@/lib/db/payments-schema";
import {
  actionLogs,
  dashboardDailyStats,
  domainEvents,
  paymentEvents,
  recoveryCohortMembers,
} from "@/lib/db/schema";
import {
  dayKeyBr,
  daysInMonth,
  isoInMonth,
  type MonthKey,
} from "@/lib/dashboard/analytics/period";
import {
  mergeCheckoutPaid,
  summarizePaidFromEvents,
  ticketMedioFromFacts,
  type PaymentRow,
} from "@/lib/dashboard/analytics/payment-truth";
import type { DashboardMonthNav } from "@/lib/dashboard/resolve-month";
import { jsonParse } from "@/lib/utils";

async function reliablePaidTotals(grokbotId: string, monthKey: MonthKey) {
  const db = getDb();
  const [paymentRows, checkoutRows] = await Promise.all([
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
  const payments = (paymentRows as PaymentRow[]).filter((p) =>
    isoInMonth(p.createdAt, monthKey),
  );
  const eventAsaasIds = paymentRows.map((p) => p.asaasEventId);
  const eventFacts = summarizePaidFromEvents(payments);
  const paidCheckouts = checkoutRows
    .filter(
      (c) =>
        c.paidAt != null &&
        isoInMonth(new Date(c.paidAt).toISOString(), monthKey),
    )
    .map((c) => ({
      id: c.id,
      conversationId: c.conversationId,
      amountCents: c.amountCents,
      paidAt: c.paidAt as number,
    }));
  return mergeCheckoutPaid(eventFacts, paidCheckouts, eventAsaasIds);
}

export async function dashboardKpis(grokbotId: string, period: DashboardMonthNav) {
  const monthKey = period.monthKey;
  const db = getDb();
  const eventsAll = await db
    .select()
    .from(domainEvents)
    .where(eq(domainEvents.grokbotId, grokbotId));
  const eventsInMonth = eventsAll.filter((e) => isoInMonth(e.createdAt, monthKey));
  const [paymentsAll, paidFacts] = await Promise.all([
    db.select().from(paymentEvents).where(eq(paymentEvents.grokbotId, grokbotId)),
    reliablePaidTotals(grokbotId, monthKey),
  ]);
  const paymentsInMonth = paymentsAll.filter((p) => isoInMonth(p.createdAt, monthKey));
  const daily = await db
    .select()
    .from(dashboardDailyStats)
    .where(eq(dashboardDailyStats.grokbotId, grokbotId));
  const handled = eventsInMonth.filter((e) => e.type === "message_handled").length;
  const forwarded = eventsInMonth.filter((e) => e.type === "message_forwarded").length;
  const kanbanMoves = eventsInMonth.filter((e) => e.type === "kanban.moved").length;
  const origin = await approachOrigin(grokbotId, eventsInMonth, daysInMonth(monthKey), monthKey);
  return {
    messagesHandled: handled,
    interested: origin.interested,
    coldFromPublicos: origin.coldFromPublicos,
    coldDispatches: origin.coldDispatches,
    provoked: origin.provoked,
    approaches: origin.approaches,
    messagesForwarded: forwarded,
    kanbanMoves,
    chargesCreated:
      eventsInMonth.filter((e) => e.type.startsWith("asaas.")).length +
      paymentsInMonth.length,
    paymentsCount: paymentsInMonth.length,
    paidCount: paidFacts.paidConversations,
    paidAmount: paidFacts.revenue,
    ticketMedio: ticketMedioFromFacts(paidFacts),
    recentEvents: eventsInMonth.slice(-20).reverse(),
    payments: paymentsInMonth.slice(-20).reverse(),
    daily: daily.map((d) => ({ day: d.day, ...jsonParse(d.statsJson, {}) })),
  };
}

/**
 * Interessados = conversas com resposta da IA.
 * Frios (Públicos) = interessados que estão na lista de Públicos (Grok foi atrás / campanha).
 * Provocados = interessados fora da lista.
 */
async function approachOrigin(
  grokbotId: string,
  events: { type: string; payloadJson: string; createdAt: string }[],
  approachDays: string[],
  monthKey: MonthKey,
) {
  const daySet = new Set(approachDays);
  const db = getDb();
  const members = await db
    .select({
      conversationId: recoveryCohortMembers.conversationId,
      proactiveStatus: recoveryCohortMembers.proactiveStatus,
      proactiveAt: recoveryCohortMembers.proactiveAt,
    })
    .from(recoveryCohortMembers)
    .where(
      and(
        eq(recoveryCohortMembers.grokbotId, grokbotId),
        eq(recoveryCohortMembers.memberStatus, "active"),
      ),
    );

  const publicIds = new Set(members.map((m) => m.conversationId));
  const handledIds = new Set<string>();
  const provokedByDay = new Map<string, number>();
  const coldByDay = new Map<string, number>();

  for (const event of events) {
    if (event.type !== "message_handled") continue;
    const payload = jsonParse<{ conversationId?: string }>(event.payloadJson, {});
    const id = String(payload.conversationId ?? "").trim();
    if (!id) continue;
    handledIds.add(id);
    const day = dayKeyBr(event.createdAt);
    if (!day || !daySet.has(day)) continue;
    if (publicIds.has(id)) {
      coldByDay.set(day, (coldByDay.get(day) ?? 0) + 1);
    } else {
      provokedByDay.set(day, (provokedByDay.get(day) ?? 0) + 1);
    }
  }

  let coldDispatches = 0;
  for (const member of members) {
    if (member.proactiveStatus !== "sent" || !member.proactiveAt) continue;
    if (!isoInMonth(member.proactiveAt, monthKey)) continue;
    coldDispatches += 1;
    const day = dayKeyBr(member.proactiveAt);
    if (!day || !daySet.has(day)) continue;
    coldByDay.set(day, (coldByDay.get(day) ?? 0) + 1);
  }

  const outreachLogs = await db
    .select({ createdAt: actionLogs.createdAt })
    .from(actionLogs)
    .where(
      and(eq(actionLogs.grokbotId, grokbotId), eq(actionLogs.kind, "recovery_outreach_sent")),
    );
  for (const log of outreachLogs) {
    if (!isoInMonth(log.createdAt, monthKey)) continue;
    const day = dayKeyBr(log.createdAt);
    if (!day || !daySet.has(day)) continue;
    coldByDay.set(day, (coldByDay.get(day) ?? 0) + 1);
  }

  let coldFromPublicos = 0;
  let provoked = 0;
  for (const id of handledIds) {
    if (publicIds.has(id)) coldFromPublicos += 1;
    else provoked += 1;
  }

  return {
    interested: handledIds.size,
    coldFromPublicos,
    coldDispatches,
    provoked,
    approaches: approachDays.map((day) => ({
      day,
      frios: coldByDay.get(day) ?? 0,
      provocados: provokedByDay.get(day) ?? 0,
    })),
  };
}