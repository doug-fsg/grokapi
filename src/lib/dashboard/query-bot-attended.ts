import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { conversationStates, domainEvents } from "@/lib/db/schema";
import type { DashboardManytalksContext } from "@/lib/dashboard/context";
import { createManytalksClient } from "@/lib/manytalks/client";
import { pickContactName, pickKanbanStage } from "@/lib/patterns/listing";
import { conversationLabels, convStatusOf } from "@/lib/recovery/conv-meta";
import { rememberConversationContact } from "@/lib/runtime/remember-contact";
import type { DashboardConversationRow } from "@/lib/dashboard/conversation-row";
import { latestPaymentSummaryByConversation } from "@/lib/dashboard/payments-by-conversation";
import { manytalksConversationUrl } from "@/lib/recovery/member-insights";
import { jsonParse, nowIso } from "@/lib/utils";
import type {
  DashboardConversationsQuery,
  DashboardConversationsResult,
} from "@/lib/dashboard/query-conversations";

/** Mesma fonte do card Atendimentos (`message_handled`). */

export async function queryBotAttendedConversations(
  ctx: Pick<
    DashboardManytalksContext,
    "grokbotId" | "manytalksBase" | "accountId" | "kanbanStages"
  >,
  input: DashboardConversationsQuery,
  client?: ReturnType<typeof createManytalksClient> | null,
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
        eq(domainEvents.type, "message_handled"),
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
      convStatus: st?.convStatus ?? "",
      negotiationStage: st?.kanbanStage ?? null,
      labels,
      assignee: "",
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
  let slice = rows.slice(start, start + pageSize);
  if (client && slice.length) {
    slice = await refreshPageSnapshots(ctx.grokbotId, client, slice);
  }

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

function unwrapConversation(raw: Record<string, unknown>): Record<string, unknown> {
  const payload = raw.payload ?? raw.data;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    return payload as Record<string, unknown>;
  }
  return raw;
}

function contactNameFromConv(conv: Record<string, unknown>, displayId: string): string | null {
  const meta = (conv.meta ?? {}) as Record<string, unknown>;
  const sender = (meta.sender ?? {}) as Record<string, unknown>;
  const contact = (conv.contact ?? meta.contact ?? {}) as Record<string, unknown>;
  const name = String(sender.name ?? contact.name ?? "").trim();
  if (!name || name === `conv-${displayId}`) return pickStoredName(conv);
  return name.slice(0, 80);
}

function pickStoredName(conv: Record<string, unknown>): string | null {
  const fallback = pickContactName(conv, "");
  if (!fallback || fallback.startsWith("conv-")) return null;
  return fallback;
}

async function refreshPageSnapshots(
  grokbotId: string,
  client: ReturnType<typeof createManytalksClient>,
  rows: DashboardConversationRow[],
): Promise<DashboardConversationRow[]> {
  const chunk = 5;
  const next = [...rows];
  for (let i = 0; i < next.length; i += chunk) {
    await Promise.all(
      next.slice(i, i + chunk).map(async (row, offset) => {
        try {
          const raw = await client.getConversation(row.conversationId);
          const conv = unwrapConversation(raw);
          const contactName = contactNameFromConv(conv, row.conversationId);
          const convStatus = convStatusOf(conv);
          const kanbanStage = pickKanbanStage(conv);
          const labels = conversationLabels(conv);
          next[i + offset] = {
            ...row,
            contactName: contactName || row.contactName,
            convStatus: convStatus || row.convStatus,
            negotiationStage: kanbanStage ?? row.negotiationStage,
            labels: labels.length ? labels : row.labels,
          };
          await rememberConversationContact({
            grokbotId,
            conversationId: row.conversationId,
            contactName,
            convStatus,
            kanbanStage: kanbanStage ?? undefined,
            labels,
          });
        } catch {
          /* linha segue com o que já estava salvo */
        }
      }),
    );
  }
  return next;
}