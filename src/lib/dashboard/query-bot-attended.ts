import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { conversationStates, domainEvents } from "@/lib/db/schema";
import type { DashboardManytalksContext } from "@/lib/dashboard/context";
import type { DashboardConversationRow } from "@/lib/dashboard/conversation-row";
import { latestPaymentSummaryByConversation } from "@/lib/dashboard/payments-by-conversation";
import { manytalksConversationUrl } from "@/lib/recovery/member-insights";
import { jsonParse, nowIso } from "@/lib/utils";
import type {
  DashboardConversationsQuery,
  DashboardConversationsResult,
} from "@/lib/dashboard/query-conversations";

const ENGAGED_EVENT_TYPES = ["message_handled", "message_forwarded"] as const;

export async function queryBotAttendedConversations(
  ctx: Pick<
    DashboardManytalksContext,
    "grokbotId" | "manytalksBase" | "accountId" | "kanbanStages"
  >,
  input: DashboardConversationsQuery,
): Promise<DashboardConversationsResult> {
  const page = Math.max(1, input.page);
  const pageSize = Math.min(50, Math.max(10, input.pageSize));
  const q = input.q.trim().toLowerCase();
  const stage = input.stage.trim();
  const db = getDb();

  const events = await db
    .select({
      type: domainEvents.type,
      payloadJson: domainEvents.payloadJson,
      createdAt: domainEvents.createdAt,
    })
    .from(domainEvents)
    .where(
      and(
        eq(domainEvents.grokbotId, ctx.grokbotId),
        inArray(domainEvents.type, [...ENGAGED_EVENT_TYPES]),
      ),
    );

  const lastEngaged = new Map<string, string>();
  for (const e of events) {
    const payload = jsonParse<{ conversationId?: string }>(e.payloadJson, {});
    const id = String(payload.conversationId ?? "").trim();
    if (!id) continue;
    const prev = lastEngaged.get(id);
    if (!prev || e.createdAt > prev) lastEngaged.set(id, e.createdAt);
  }

  const ids = [...lastEngaged.keys()];
  if (!ids.length) {
    return {
      rows: [],
      page,
      pageSize,
      hasMore: false,
      fetchedAt: nowIso(),
      note: null,
    };
  }

  const states = await db
    .select()
    .from(conversationStates)
    .where(
      and(
        eq(conversationStates.grokbotId, ctx.grokbotId),
        inArray(conversationStates.conversationId, ids),
      ),
    );

  const stateByConv = new Map(states.map((s) => [s.conversationId, s]));

  let rows: DashboardConversationRow[] = ids.map((conversationId) => {
    const st = stateByConv.get(conversationId);
    const labels = jsonParse<string[]>(st?.labelsJson, []);
    return {
      conversationId,
      contactName: st?.contactName?.trim() || `Conversa ${conversationId}`,
      convStatus: st?.convStatus ?? "open",
      negotiationStage: st?.kanbanStage ?? null,
      labels,
      assignee: st?.assigneeName?.trim() || "sem-atendente",
      inboxId: st?.inboxId ?? null,
      lastActivityAt: lastEngaged.get(conversationId) ?? st?.updatedAt ?? null,
      conversationUrl: manytalksConversationUrl(
        ctx.manytalksBase,
        ctx.accountId,
        conversationId,
      ),
      paymentSummary: null,
    };
  });

  if (input.status !== "all") {
    rows = rows.filter((r) => r.convStatus.toLowerCase() === input.status);
  }
  if (stage) {
    const want = stage.toLowerCase();
    rows = rows.filter(
      (r) => (r.negotiationStage ?? "").toLowerCase() === want,
    );
  }
  if (input.inboxId != null) {
    rows = rows.filter((r) => r.inboxId === input.inboxId);
  }
  if (q.length >= 2) {
    rows = rows.filter(
      (r) =>
        r.contactName.toLowerCase().includes(q) ||
        r.conversationId.includes(q),
    );
  }

  rows.sort((a, b) => {
    const ta = a.lastActivityAt ?? "";
    const tb = b.lastActivityAt ?? "";
    return ta < tb ? 1 : -1;
  });

  const total = rows.length;
  const start = (page - 1) * pageSize;
  const slice = rows.slice(start, start + pageSize);

  const payMap = await latestPaymentSummaryByConversation(
    ctx.grokbotId,
    slice.map((r) => r.conversationId),
  );
  const withPay = slice.map((r) => ({
    ...r,
    paymentSummary: payMap.get(r.conversationId) ?? null,
  }));

  return {
    rows: withPay,
    page,
    pageSize,
    hasMore: start + pageSize < total,
    fetchedAt: nowIso(),
    note: null,
  };
}