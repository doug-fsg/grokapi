import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { recoveryCampaigns } from "@/lib/db/schema";
import { enqueueJob, touchJobHeartbeat } from "@/lib/jobs/queue";
import type { createManytalksClient } from "@/lib/manytalks/client";
import { applyCohortMembers } from "@/lib/recovery/campaign-store";
import { recoveryFiltersLabel } from "@/lib/recovery/filters";
import {
  writeRecoveryScanCheckpoint,
  type RecoveryScanCheckpoint,
} from "@/lib/recovery/scan-checkpoint";
import { recoveryBatchSize } from "@/lib/recovery/scan-config";
import { assertRecoveryScanContinues } from "@/lib/recovery/scan-control";
import { scoreRecoveryCandidate } from "@/lib/recovery/scan-eval";
import {
  clearRecoveryScanProgress,
  writeRecoveryScanProgress,
} from "@/lib/recovery/write-scan-progress";
import { nowIso } from "@/lib/utils";
import type { RecoveryScanJobResult } from "@/lib/recovery/scan-control";

export async function analyzeCheckpointBatch(opts: {
  grokbotId: string;
  campaignId: string;
  client: ReturnType<typeof createManytalksClient>;
  checkpoint: RecoveryScanCheckpoint;
  typicalMinutes: string;
  jobId?: string;
}): Promise<RecoveryScanJobResult> {
  const cp = opts.checkpoint;
  const filters = cp.filters;
  const crmConfigured = filters.loseLabels.length > 0 || filters.loseStages.length > 0;
  const batch = recoveryBatchSize();
  const end = Math.min(cp.candidates.length, cp.nextIndex + batch);

  await writeRecoveryScanProgress(
    opts.campaignId,
    {
      phase: "analyzing",
      label: filters.useHeuristic
        ? "Analisando mensagens das conversas…"
        : "Aplicando filtros de CRM e limite…",
      startedAt: cp.startedAt,
      typicalMinutes: opts.typicalMinutes,
      conversationsTarget: filters.maxConversations,
      conversationsListed: cp.listed,
      conversationsAnalyzed: cp.nextIndex,
      conversationsAnalyzeTotal: cp.candidates.length,
      membersFound: cp.scored.length,
    },
    { force: true },
  );

  for (let i = cp.nextIndex; i < end; i++) {
    if (opts.jobId) await touchJobHeartbeat(opts.jobId);
    await assertRecoveryScanContinues(opts.campaignId);
    if (cp.scored.length >= filters.maxConversations) {
      cp.nextIndex = cp.candidates.length;
      break;
    }

    const cand = cp.candidates[i]!;
    const scored = await scoreRecoveryCandidate({
      client: opts.client,
      candidate: cand,
      useHeuristic: filters.useHeuristic,
      crmConfigured,
    });
    if (scored.kind === "skip") {
      if (scored.reason === "no_text") cp.skippedNoText += 1;
      else cp.skippedHeuristic += 1;
    } else {
      cp.scored.push({ score: scored.score, member: scored.member });
    }
    cp.nextIndex = i + 1;

    await writeRecoveryScanProgress(opts.campaignId, {
      phase: "analyzing",
      label: filters.useHeuristic
        ? "Analisando mensagens das conversas…"
        : "Aplicando filtros de CRM e limite…",
      startedAt: cp.startedAt,
      typicalMinutes: opts.typicalMinutes,
      conversationsTarget: filters.maxConversations,
      conversationsListed: cp.listed,
      conversationsAnalyzed: cp.nextIndex,
      conversationsAnalyzeTotal: cp.candidates.length,
      membersFound: cp.scored.length,
    });
  }

  await writeRecoveryScanCheckpoint(opts.campaignId, cp);

  const filled = cp.scored.length >= filters.maxConversations;
  const exhausted = cp.nextIndex >= cp.candidates.length;
  if (!filled && !exhausted) {
    const runAt = new Date(Date.now() + 400).toISOString();
    await enqueueJob(
      "build_recovery_cohort",
      {
        grokbotId: opts.grokbotId,
        campaignId: opts.campaignId,
        filters,
        mergePolicy: cp.mergePolicy,
        scanMode: cp.scanMode,
        excludeConversationIds: cp.excludeConversationIds,
      },
      runAt,
    );
    await getDb()
      .update(recoveryCampaigns)
      .set({ scanStatus: "pending", updatedAt: nowIso() })
      .where(eq(recoveryCampaigns.id, opts.campaignId));
    return "continued";
  }

  return finalizeScan(opts.grokbotId, opts.campaignId, cp, opts.typicalMinutes);
}

async function finalizeScan(
  grokbotId: string,
  campaignId: string,
  cp: RecoveryScanCheckpoint,
  typicalMinutes: string,
): Promise<RecoveryScanJobResult> {
  await assertRecoveryScanContinues(campaignId);
  cp.scored.sort((a, b) => b.score - a.score);
  const members = cp.scored.slice(0, cp.filters.maxConversations).map((s) => s.member);

  if (!members.length) {
    throw new Error(
      cp.excludeConversationIds.length
        ? "Não há conversas novas com esses filtros. Tente ampliar o limite ou afrouxar filtros."
        : "Nenhuma conversa na cohort com esses filtros (confira inbox, CRM e heurística).",
    );
  }

  await writeRecoveryScanProgress(
    campaignId,
    {
      phase: "saving",
      label: "Salvando contatos na lista…",
      startedAt: cp.startedAt,
      typicalMinutes,
      conversationsTarget: cp.filters.maxConversations,
      conversationsListed: cp.listed,
      conversationsAnalyzed: cp.nextIndex,
      conversationsAnalyzeTotal: cp.candidates.length,
      membersFound: members.length,
    },
    { force: true },
  );

  await applyCohortMembers({
    campaignId,
    grokbotId,
    mergePolicy: cp.mergePolicy,
    members,
  });
  await clearRecoveryScanProgress(campaignId);
  await getDb()
    .update(recoveryCampaigns)
    .set({ filtersJson: JSON.stringify(cp.filters), updatedAt: nowIso() })
    .where(eq(recoveryCampaigns.id, campaignId));

  console.log(
    `[recovery] cohort scan OK bot=${grokbotId.slice(0, 8)}… n=${members.length} listed=${cp.listed} candidates=${cp.candidates.length} analyzed=${cp.nextIndex}${cp.filters.useHeuristic ? ` skip_no_text=${cp.skippedNoText} skip_heur=${cp.skippedHeuristic}` : ""} ${recoveryFiltersLabel(cp.filters)}`,
  );
  return "done";
}
