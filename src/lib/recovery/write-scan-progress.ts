import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { recoveryCampaigns } from "@/lib/db/schema";
import {
  computeRecoveryPercent,
  estimateRecoveryEtaSeconds,
  type RecoveryScanPhase,
  type RecoveryScanProgress,
} from "@/lib/recovery/scan-progress";
import { nowIso } from "@/lib/utils";

const throttle = new Map<string, { at: number; phase: RecoveryScanPhase }>();
const PROGRESS_DB_MIN_MS = Number(process.env.RECOVERY_PROGRESS_MIN_MS ?? 1_500);

export type WriteRecoveryProgressInput = {
  phase: RecoveryScanPhase;
  label: string;
  startedAt: string;
  typicalMinutes: string;
  conversationsTarget: number;
  conversationsListed?: number;
  conversationsAnalyzed?: number;
  conversationsAnalyzeTotal?: number;
  membersFound?: number;
  scanMode?: "fresh" | "append";
};

export async function writeRecoveryScanProgress(
  campaignId: string,
  partial: WriteRecoveryProgressInput,
  opts?: { force?: boolean },
): Promise<RecoveryScanProgress | null> {
  const [existing] = await getDb()
    .select({ scanProgressJson: recoveryCampaigns.scanProgressJson })
    .from(recoveryCampaigns)
    .where(eq(recoveryCampaigns.id, campaignId))
    .limit(1);
  let checkpoint: unknown;
  let prevScanMode: "fresh" | "append" | undefined;
  if (existing?.scanProgressJson) {
    try {
      const parsed = JSON.parse(existing.scanProgressJson) as {
        checkpoint?: unknown;
        scanMode?: unknown;
      };
      checkpoint = parsed.checkpoint;
      prevScanMode = parsed.scanMode === "append" ? "append" : parsed.scanMode === "fresh" ? "fresh" : undefined;
    } catch {
      checkpoint = undefined;
    }
  }

  const prev = throttle.get(campaignId);
  const now = Date.now();
  const phaseChanged = !prev || prev.phase !== partial.phase;
  if (
    !opts?.force &&
    !phaseChanged &&
    prev &&
    now - prev.at < PROGRESS_DB_MIN_MS
  ) {
    return null;
  }
  throttle.set(campaignId, { at: now, phase: partial.phase });

  const conversationsListed = partial.conversationsListed ?? 0;
  const conversationsAnalyzed = partial.conversationsAnalyzed ?? 0;
  const conversationsAnalyzeTotal = partial.conversationsAnalyzeTotal ?? 0;
  const membersFound = partial.membersFound ?? 0;

  const percent = computeRecoveryPercent({
    phase: partial.phase,
    conversationsListed,
    conversationsAnalyzed,
    conversationsAnalyzeTotal,
  });

  const progress: RecoveryScanProgress = {
    phase: partial.phase,
    label: partial.label,
    percent,
    conversationsTarget: partial.conversationsTarget,
    conversationsListed,
    conversationsAnalyzed,
    conversationsAnalyzeTotal,
    membersFound,
    etaSeconds: estimateRecoveryEtaSeconds(partial.startedAt, percent, partial.phase),
    startedAt: partial.startedAt,
    typicalMinutes: partial.typicalMinutes,
    scanMode: partial.scanMode ?? prevScanMode,
  };

  await getDb()
    .update(recoveryCampaigns)
    .set({
      scanProgressJson: JSON.stringify(
        checkpoint !== undefined ? { ...progress, checkpoint } : progress,
      ),
      updatedAt: nowIso(),
    })
    .where(eq(recoveryCampaigns.id, campaignId));

  return progress;
}

export async function clearRecoveryScanProgress(campaignId: string) {
  throttle.delete(campaignId);
  await getDb()
    .update(recoveryCampaigns)
    .set({ scanProgressJson: null, updatedAt: nowIso() })
    .where(eq(recoveryCampaigns.id, campaignId));
}