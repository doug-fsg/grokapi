import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  dashboardDailyStats,
  domainEvents,
  paymentEvents,
  recoveryCohortMembers,
} from "@/lib/db/schema";
import { jsonParse } from "@/lib/utils";

export async function dashboardKpis(grokbotId: string) {
  const db = getDb();
  const events = await db
    .select()
    .from(domainEvents)
    .where(eq(domainEvents.grokbotId, grokbotId));
  const payments = await db
    .select()
    .from(paymentEvents)
    .where(eq(paymentEvents.grokbotId, grokbotId));
  const daily = await db
    .select()
    .from(dashboardDailyStats)
    .where(eq(dashboardDailyStats.grokbotId, grokbotId));
  const paid = payments.filter((p) =>
    String(p.status ?? "").toUpperCase().match(/RECEIVED|CONFIRMED|PAID/),
  );
  const handled = events.filter((e) => e.type === "message_handled").length;
  const forwarded = events.filter((e) => e.type === "message_forwarded").length;
  const kanbanMoves = events.filter((e) => e.type === "kanban.moved").length;
  const paidAmount = paid.reduce((s, p) => s + Number(p.amount ?? 0), 0);
  const origin = await approachOrigin(grokbotId, events);
  return {
    messagesHandled: handled,
    interested: origin.interested,
    coldApproaches: origin.coldApproaches,
    provoked: origin.provoked,
    approaches: origin.approaches,
    messagesForwarded: forwarded,
    kanbanMoves,
    chargesCreated: events.filter((e) => e.type.startsWith("asaas.")).length + payments.length,
    paymentsCount: payments.length,
    paidCount: paid.length,
    paidAmount,
    ticketMedio: paid.length ? paidAmount / paid.length : 0,
    recentEvents: events.slice(-20).reverse(),
    payments: payments.slice(-20).reverse(),
    daily: daily.map((d) => ({ day: d.day, ...jsonParse(d.statsJson, {}) })),
  };
}

function dayKey(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

/** Interessados = conversas em que a IA respondeu. Frios = Públicos com abordagem enviada. Provocados = resposta da IA fora dessa lista. */
async function approachOrigin(
  grokbotId: string,
  events: { type: string; payloadJson: string; createdAt: string }[],
) {
  const members = await getDb()
    .select({
      conversationId: recoveryCohortMembers.conversationId,
      proactiveStatus: recoveryCohortMembers.proactiveStatus,
      proactiveAt: recoveryCohortMembers.proactiveAt,
    })
    .from(recoveryCohortMembers)
    .where(eq(recoveryCohortMembers.grokbotId, grokbotId));

  const publicIds = new Set(members.map((m) => m.conversationId));
  const handledIds = new Set<string>();
  const provokedByDay = new Map<string, number>();

  for (const event of events) {
    if (event.type !== "message_handled") continue;
    const payload = jsonParse<{ conversationId?: string }>(event.payloadJson, {});
    const id = String(payload.conversationId ?? "").trim();
    if (!id) continue;
    handledIds.add(id);
    if (publicIds.has(id)) continue;
    const day = dayKey(event.createdAt);
    if (!day) continue;
    provokedByDay.set(day, (provokedByDay.get(day) ?? 0) + 1);
  }

  const coldByDay = new Map<string, number>();
  let coldApproaches = 0;
  for (const member of members) {
    if (member.proactiveStatus !== "sent" || !member.proactiveAt) continue;
    coldApproaches += 1;
    const day = dayKey(member.proactiveAt);
    if (!day) continue;
    coldByDay.set(day, (coldByDay.get(day) ?? 0) + 1);
  }

  const days: string[] = [];
  const cursor = new Date();
  cursor.setUTCHours(0, 0, 0, 0);
  for (let i = 13; i >= 0; i--) {
    const d = new Date(cursor);
    d.setUTCDate(cursor.getUTCDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }

  let provoked = 0;
  for (const id of handledIds) {
    if (!publicIds.has(id)) provoked += 1;
  }

  return {
    interested: handledIds.size,
    coldApproaches,
    provoked,
    approaches: days.map((day) => ({
      day,
      frios: coldByDay.get(day) ?? 0,
      provocados: provokedByDay.get(day) ?? 0,
    })),
  };
}