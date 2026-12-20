import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbotsInboxes } from "@/lib/db/schema";
import {
  fallbackBotInboxOptions,
  parseRecoveryInboxOptions,
} from "@/lib/recovery/account-inboxes";
import { touchJobHeartbeat } from "@/lib/jobs/queue";
import type { createManytalksClient } from "@/lib/manytalks/client";
import {
  listConversationsMatching,
  pickContactName,
  pickDisplayId,
  pickKanbanStage,
} from "@/lib/patterns/listing";
import {
  conversationLabels,
  convStatusOf,
  matchesLoseCrm,
  matchesWin,
  pickContactId,
  pickInboxId,
} from "@/lib/recovery/conv-meta";
import type { RecoveryFilters } from "@/lib/recovery/filters";
import {
  writeRecoveryScanCheckpoint,
  type RecoveryScanCandidate,
  type RecoveryScanCheckpoint,
} from "@/lib/recovery/scan-checkpoint";
import { recoveryListCap, recoveryListMaxPages } from "@/lib/recovery/scan-config";
import { assertRecoveryScanContinues } from "@/lib/recovery/scan-control";
import { writeRecoveryScanProgress } from "@/lib/recovery/write-scan-progress";

function toCandidate(conv: Record<string, unknown>): RecoveryScanCandidate | null {
  const displayId = pickDisplayId(conv);
  if (!displayId) return null;
  return {
    conversation_id: displayId,
    contact_id: pickContactId(conv),
    contact_name: pickContactName(conv, displayId),
    conv_status: convStatusOf(conv),
    inbox_id: pickInboxId(conv),
    stage: pickKanbanStage(conv),
    labels: conversationLabels(conv),
  };
}

export async function listAndBuildCheckpoint(opts: {
  grokbotId: string;
  campaignId: string;
  filters: RecoveryFilters;
  mergePolicy: "replace" | "merge";
  client: ReturnType<typeof createManytalksClient>;
  startedAt: string;
  typicalMinutes: string;
  excludeConversationIds: string[];
  scanMode: "fresh" | "append";
  jobId?: string;
}): Promise<RecoveryScanCheckpoint> {
  const exclude = new Set(opts.excludeConversationIds);
  await writeRecoveryScanProgress(
    opts.campaignId,
    {
      phase: "listing",
      label: "Listando conversas no ManyTalks…",
      startedAt: opts.startedAt,
      typicalMinutes: opts.typicalMinutes,
      conversationsTarget: opts.filters.maxConversations,
    },
    { force: true },
  );

  const botInboxes = await getDb()
    .select({
      inboxId: grokbotsInboxes.inboxId,
      inboxName: grokbotsInboxes.inboxName,
    })
    .from(grokbotsInboxes)
    .where(eq(grokbotsInboxes.grokbotId, opts.grokbotId));
  const configuredIds = new Set(botInboxes.map((i) => i.inboxId));
  let accountInboxes = fallbackBotInboxOptions(botInboxes);
  try {
    accountInboxes = parseRecoveryInboxOptions(await opts.client.listInboxes(), configuredIds);
    if (!accountInboxes.length) accountInboxes = fallbackBotInboxOptions(botInboxes);
  } catch {
    accountInboxes = fallbackBotInboxOptions(botInboxes);
  }
  const allowedInboxIds = new Set(accountInboxes.map((i) => i.id));
  const resolvedInboxBug = opts.filters.status === "resolved" && opts.filters.inboxId != null;
  const listCap = recoveryListCap({
    useHeuristic: opts.filters.useHeuristic,
    maxConversations: opts.filters.maxConversations,
    excludeCount: exclude.size,
  });

  const pool = await listConversationsMatching({
    client: opts.client,
    status: opts.filters.status,
    inboxId: opts.filters.inboxId,
    labels: opts.filters.listLabels,
    allowedInboxIds,
    max: listCap,
    maxPages: recoveryListMaxPages(listCap),
    whatsappOnly: false,
    resolvedInboxBug,
    shouldAbort: async () => {
      if (opts.jobId) await touchJobHeartbeat(opts.jobId);
      await assertRecoveryScanContinues(opts.campaignId);
    },
    onPage: async (_page, listed) => {
      await writeRecoveryScanProgress(opts.campaignId, {
        phase: "listing",
        label: "Listando conversas no ManyTalks…",
        startedAt: opts.startedAt,
        typicalMinutes: opts.typicalMinutes,
        conversationsTarget: opts.filters.maxConversations,
        conversationsListed: listed,
      });
    },
  });

  const crmConfigured =
    opts.filters.loseLabels.length > 0 || opts.filters.loseStages.length > 0;
  const candidates: RecoveryScanCandidate[] = [];
  for (const conv of pool) {
    if (matchesWin(conv, opts.filters.winLabels, opts.filters.winStages)) continue;
    if (
      crmConfigured &&
      !matchesLoseCrm(conv, opts.filters.loseLabels, opts.filters.loseStages, opts.filters.crmMatch)
    ) {
      continue;
    }
    const cand = toCandidate(conv);
    if (!cand || exclude.has(cand.conversation_id)) continue;
    candidates.push(cand);
  }

  const checkpoint: RecoveryScanCheckpoint = {
    scanRunId: crypto.randomUUID(),
    scanMode: opts.scanMode,
    mergePolicy: opts.mergePolicy,
    filters: opts.filters,
    excludeConversationIds: opts.excludeConversationIds,
    candidates,
    nextIndex: 0,
    scored: [],
    skippedNoText: 0,
    skippedHeuristic: 0,
    listed: pool.length,
    startedAt: opts.startedAt,
  };
  await writeRecoveryScanCheckpoint(opts.campaignId, checkpoint);
  return checkpoint;
}
