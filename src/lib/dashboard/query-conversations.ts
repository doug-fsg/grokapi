import { unwrapList } from "@/lib/manytalks/client";
import { pickDisplayId, unwrapConversations } from "@/lib/patterns/listing";
import { nowIso } from "@/lib/utils";
import type { DashboardManytalksContext } from "@/lib/dashboard/context";
import {
  convToDashboardRow,
  stageMatchesFilter,
  type DashboardConversationRow,
} from "@/lib/dashboard/conversation-row";
import { latestPaymentSummaryByConversation } from "@/lib/dashboard/payments-by-conversation";

export type DashboardConversationsQuery = {
  page: number;
  pageSize: number;
  q: string;
  status: "all" | "open" | "resolved" | "pending";
  stage: string;
  inboxId: number | null;
};

export type DashboardConversationsResult = {
  rows: DashboardConversationRow[];
  page: number;
  pageSize: number;
  hasMore: boolean;
  fetchedAt: string;
  note: string | null;
};

const MT_BATCH_END = 15;
/** Máx. páginas ManyTalks numa requisição com filtro de estágio (evita 60s+ de espera). */
const STAGE_SCAN_CAP = 8;

function convPassesInbox(conv: Record<string, unknown>, inboxId: number | null): boolean {
  if (inboxId == null) return true;
  const rawInbox =
    conv.inbox_id ??
    (conv.meta as { inbox?: { id?: number } } | undefined)?.inbox?.id;
  const n = Number(rawInbox);
  return Number.isFinite(n) && n === inboxId;
}

function convPassesStatus(conv: Record<string, unknown>, status: string): boolean {
  if (status === "all") return true;
  return String(conv.status ?? "open").toLowerCase() === status;
}

function filterConversations(
  batch: Record<string, unknown>[],
  input: Pick<DashboardConversationsQuery, "status" | "stage">,
  kanbanStages: string[],
  inboxId: number | null,
): Record<string, unknown>[] {
  const stage = input.stage.trim();
  return batch.filter((conv) => {
    if (!convPassesInbox(conv, inboxId)) return false;
    if (!convPassesStatus(conv, input.status)) return false;
    if (stage && !stageMatchesFilter(conv, stage, kanbanStages)) return false;
    return true;
  });
}

async function attachPayments(
  grokbotId: string,
  rows: DashboardConversationRow[],
): Promise<DashboardConversationRow[]> {
  const map = await latestPaymentSummaryByConversation(
    grokbotId,
    rows.map((r) => r.conversationId),
  );
  return rows.map((r) => ({
    ...r,
    paymentSummary: map.get(r.conversationId) ?? r.paymentSummary,
  }));
}

function toRows(
  convs: Record<string, unknown>[],
  mapCtx: { manytalksBase: string; accountId: number; kanbanStages: string[] },
): DashboardConversationRow[] {
  return convs
    .map((c) => convToDashboardRow(c, mapCtx, null))
    .filter((r): r is DashboardConversationRow => r != null);
}

/** Uma página ManyTalks por requisição (rápido). */
async function listOneManytalksPage(
  ctx: DashboardManytalksContext,
  input: DashboardConversationsQuery,
): Promise<DashboardConversationsResult> {
  const page = Math.max(1, input.page);
  const pageSize = Math.min(50, Math.max(10, input.pageSize));
  const apiStatus = input.status === "all" ? "all" : input.status;
  const mapCtx = {
    manytalksBase: ctx.manytalksBase,
    accountId: ctx.accountId,
    kanbanStages: ctx.kanbanStages,
  };

  const raw = await ctx.client.listConversations({
    status: apiStatus,
    inboxId: input.inboxId,
    page,
  });
  const batch = unwrapConversations(raw);
  const filtered = filterConversations(batch, input, ctx.kanbanStages, input.inboxId);
  const rows = await attachPayments(ctx.grokbotId, toRows(filtered.slice(0, pageSize), mapCtx));

  return {
    rows,
    page,
    pageSize,
    hasMore: batch.length >= MT_BATCH_END,
    fetchedAt: nowIso(),
    note: null,
  };
}

/** Paginação com filtro de estágio: varre poucas páginas MT até montar a página pedida. */
async function listWithStageFilter(
  ctx: DashboardManytalksContext,
  input: DashboardConversationsQuery,
): Promise<DashboardConversationsResult> {
  const page = Math.max(1, input.page);
  const pageSize = Math.min(50, Math.max(10, input.pageSize));
  const apiStatus = input.status === "all" ? "all" : input.status;
  const skip = (page - 1) * pageSize;
  const mapCtx = {
    manytalksBase: ctx.manytalksBase,
    accountId: ctx.accountId,
    kanbanStages: ctx.kanbanStages,
  };

  const collected: Record<string, unknown>[] = [];
  let matched = 0;
  let mtPage = 1;
  let scanCapHit = false;
  let lastBatchLen = 0;

  while (collected.length < pageSize && mtPage <= STAGE_SCAN_CAP) {
    const raw = await ctx.client.listConversations({
      status: apiStatus,
      inboxId: input.inboxId,
      page: mtPage,
    });
    const batch = unwrapConversations(raw);
    lastBatchLen = batch.length;
    if (!batch.length) break;

    const filtered = filterConversations(batch, input, ctx.kanbanStages, input.inboxId);
    for (const conv of filtered) {
      if (matched < skip) {
        matched += 1;
        continue;
      }
      collected.push(conv);
      matched += 1;
      if (collected.length >= pageSize) break;
    }

    if (batch.length < MT_BATCH_END) break;
    mtPage += 1;
  }

  if (mtPage >= STAGE_SCAN_CAP && collected.length < pageSize && lastBatchLen >= MT_BATCH_END) {
    scanCapHit = true;
  }

  const rows = await attachPayments(ctx.grokbotId, toRows(collected, mapCtx));
  return {
    rows,
    page,
    pageSize,
    hasMore: collected.length >= pageSize,
    fetchedAt: nowIso(),
    note: scanCapHit
      ? "Filtro por estágio: limite de consulta atingido. Use Próxima ou refine a busca."
      : null,
  };
}

export async function queryDashboardConversations(
  ctx: DashboardManytalksContext,
  input: DashboardConversationsQuery,
): Promise<DashboardConversationsResult> {
  const page = Math.max(1, input.page);
  const pageSize = Math.min(50, Math.max(10, input.pageSize));
  const q = input.q.trim();
  const stage = input.stage.trim();
  const mapCtx = {
    manytalksBase: ctx.manytalksBase,
    accountId: ctx.accountId,
    kanbanStages: ctx.kanbanStages,
  };

  if (q.length >= 2) {
    const result = await searchDashboardConversations(ctx, q, stage, input.status, input.inboxId);
    const start = (page - 1) * pageSize;
    const slice = result.rows.slice(start, start + pageSize);
    const withPay = await attachPayments(ctx.grokbotId, slice);
    return {
      rows: withPay,
      page,
      pageSize,
      hasMore: start + pageSize < result.rows.length,
      fetchedAt: nowIso(),
      note: result.note,
    };
  }

  if (stage) {
    return listWithStageFilter(ctx, input);
  }

  return listOneManytalksPage(ctx, input);
}

async function searchDashboardConversations(
  ctx: DashboardManytalksContext,
  q: string,
  stage: string,
  status: string,
  inboxId: number | null,
): Promise<{ rows: DashboardConversationRow[]; note: string | null }> {
  const rawSearch = await ctx.client.searchContacts(q);
  const contacts = unwrapList<Record<string, unknown>>(rawSearch as never).slice(0, 24);
  const mapCtx = {
    manytalksBase: ctx.manytalksBase,
    accountId: ctx.accountId,
    kanbanStages: ctx.kanbanStages,
  };
  const byId = new Map<string, Record<string, unknown>>();

  for (const contact of contacts) {
    const contactId = Number(contact.id);
    if (!Number.isFinite(contactId)) continue;
    let convs: Record<string, unknown>[] = [];
    try {
      const raw = await ctx.client.listContactConversations(contactId);
      convs = unwrapConversations(raw);
    } catch {
      continue;
    }
    const querySlice = { status, stage } as Pick<DashboardConversationsQuery, "status" | "stage">;
    for (const conv of filterConversations(convs, querySlice, ctx.kanbanStages, inboxId)) {
      const id = pickDisplayId(conv);
      if (!id) continue;
      byId.set(id, conv);
    }
  }

  const sorted = [...byId.values()].sort((a, b) => {
    const ta =
      Number(a.last_activity_at) || Date.parse(String(a.timestamp ?? "")) || 0;
    const tb =
      Number(b.last_activity_at) || Date.parse(String(b.timestamp ?? "")) || 0;
    return tb - ta;
  });

  const rows = toRows(sorted, mapCtx);

  return {
    rows,
    note:
      contacts.length >= 24
        ? "Busca limitada a 24 contatos por consulta. Refine o termo se faltar alguém."
        : null,
  };
}