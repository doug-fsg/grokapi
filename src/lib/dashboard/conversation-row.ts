import {
  pickAssigneeName,
  pickContactName,
  pickConversationActivityMs,
  pickDisplayId,
  pickKanbanStage,
  unwrapConversations,
} from "@/lib/patterns/listing";
import { conversationLabels, convStatusOf, pickInboxId } from "@/lib/recovery/conv-meta";
import { manytalksConversationUrl } from "@/lib/recovery/member-insights";

export type DashboardConversationRow = {
  conversationId: string;
  contactName: string;
  convStatus: string;
  negotiationStage: string | null;
  labels: string[];
  assignee: string;
  inboxId: number | null;
  lastActivityAt: string | null;
  conversationUrl: string;
  paymentSummary: string | null;
};

export function negotiationStageLabel(
  conv: Record<string, unknown>,
  kanbanStages: string[],
): string | null {
  const raw = pickKanbanStage(conv);
  if (!raw) return null;
  const norm = raw.toLowerCase();
  const fromConfig = kanbanStages.find((s) => s.toLowerCase() === norm);
  return fromConfig ?? raw;
}

export function stageMatchesFilter(
  conv: Record<string, unknown>,
  stageFilter: string,
  kanbanStages: string[],
): boolean {
  const filter = stageFilter.trim().toLowerCase();
  if (!filter) return true;
  const label = negotiationStageLabel(conv, kanbanStages);
  if (!label) return false;
  return label.toLowerCase() === filter;
}

export function convToDashboardRow(
  conv: Record<string, unknown>,
  ctx: { manytalksBase: string; accountId: number; kanbanStages: string[] },
  paymentSummary?: string | null,
): DashboardConversationRow | null {
  const conversationId = pickDisplayId(conv);
  if (!conversationId) return null;
  return {
    conversationId,
    contactName: pickContactName(conv, conversationId),
    convStatus: convStatusOf(conv),
    negotiationStage: negotiationStageLabel(conv, ctx.kanbanStages),
    labels: conversationLabels(conv),
    assignee: pickAssigneeName(conv),
    inboxId: pickInboxId(conv),
    lastActivityAt: activityIso(conv),
    conversationUrl: manytalksConversationUrl(ctx.manytalksBase, ctx.accountId, conversationId),
    paymentSummary: paymentSummary ?? null,
  };
}

function activityIso(conv: Record<string, unknown>): string | null {
  const ms = pickConversationActivityMs(conv);
  if (ms == null) return null;
  return new Date(ms).toISOString();
}

export function inboxNameFromConv(conv: Record<string, unknown>): string | null {
  const meta = (conv.meta ?? {}) as { inbox?: { name?: string } };
  const n = meta.inbox?.name?.trim();
  return n || null;
}

export { unwrapConversations };