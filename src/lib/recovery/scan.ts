import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbots, grokbotsSecrets, recoveryCampaigns } from "@/lib/db/schema";
import { createManytalksClient } from "@/lib/manytalks/client";
import { manytalksTokenFromEnc } from "@/lib/manytalks/token";
import type { RecoveryFilters } from "@/lib/recovery/filters";
import { readRecoveryScanCheckpoint } from "@/lib/recovery/scan-checkpoint";
import { analyzeCheckpointBatch } from "@/lib/recovery/scan-batch";
import {
  isRecoveryScanStopped,
  readRecoveryScanStatus,
  type RecoveryScanJobResult,
} from "@/lib/recovery/scan-control";
import { listAndBuildCheckpoint } from "@/lib/recovery/scan-list";
import { typicalMinutesForRecovery } from "@/lib/recovery/scan-progress";
import {
  clearRecoveryScanProgress,
  writeRecoveryScanProgress,
} from "@/lib/recovery/write-scan-progress";
import { nowIso } from "@/lib/utils";

export type { RecoveryScanJobResult };

export async function runRecoveryCohortScan(
  grokbotId: string,
  campaignId: string,
  filters: RecoveryFilters,
  mergePolicy: "replace" | "merge",
  opts?: {
    excludeConversationIds?: string[];
    jobId?: string;
    scanMode?: "fresh" | "append";
  },
): Promise<RecoveryScanJobResult> {
  const db = getDb();
  const status = await readRecoveryScanStatus(campaignId);
  if (status === "cancelled") return "cancelled";
  if (status === "paused") return "paused";

  const [bot] = await db.select().from(grokbots).where(eq(grokbots.id, grokbotId)).limit(1);
  if (!bot) throw new Error("Bot não encontrado.");

  const [secrets] = await db
    .select()
    .from(grokbotsSecrets)
    .where(eq(grokbotsSecrets.grokbotId, grokbotId))
    .limit(1);
  const token = manytalksTokenFromEnc(secrets?.manytalksTokenEnc);
  if (!token) throw new Error("Token ManyTalks ausente.");

  let checkpoint = await readRecoveryScanCheckpoint(campaignId);
  const startedAt = checkpoint?.startedAt ?? nowIso();
  const typicalMinutes = typicalMinutesForRecovery(filters.useHeuristic, filters.maxConversations);

  await db
    .update(recoveryCampaigns)
    .set({
      scanStatus: "running",
      scanError: null,
      filtersJson: JSON.stringify(filters),
      mergePolicy,
      updatedAt: nowIso(),
    })
    .where(eq(recoveryCampaigns.id, campaignId));

  try {
    const client = createManytalksClient({
      base: bot.manytalksBase,
      accountId: bot.manytalksAccountId,
      token,
    });

    if (!checkpoint) {
      checkpoint = await listAndBuildCheckpoint({
        grokbotId,
        campaignId,
        filters,
        mergePolicy,
        client,
        startedAt,
        typicalMinutes,
        excludeConversationIds: opts?.excludeConversationIds ?? [],
        scanMode: opts?.scanMode === "append" ? "append" : "fresh",
        jobId: opts?.jobId,
      });
    }

    return await analyzeCheckpointBatch({
      grokbotId,
      campaignId,
      client,
      checkpoint,
      typicalMinutes,
      jobId: opts?.jobId,
    });
  } catch (err) {
    if (isRecoveryScanStopped(err)) {
      if (err.reason === "paused") {
        await writeRecoveryScanProgress(
          campaignId,
          {
            phase: "paused",
            label: "Busca pausada. Você pode continuar depois.",
            startedAt,
            typicalMinutes,
            conversationsTarget: filters.maxConversations,
            conversationsListed: checkpoint?.listed ?? 0,
            conversationsAnalyzed: checkpoint?.nextIndex ?? 0,
            conversationsAnalyzeTotal: checkpoint?.candidates.length ?? 0,
            membersFound: checkpoint?.scored.length ?? 0,
          },
          { force: true },
        );
        return "paused";
      }
      await clearRecoveryScanProgress(campaignId);
      return "cancelled";
    }
    const msg = err instanceof Error ? err.message : String(err);
    await clearRecoveryScanProgress(campaignId);
    await db
      .update(recoveryCampaigns)
      .set({
        scanStatus: "error",
        scanError: msg,
        updatedAt: nowIso(),
      })
      .where(eq(recoveryCampaigns.id, campaignId));
    throw err;
  }
}
