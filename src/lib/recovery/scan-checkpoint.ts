import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { recoveryCampaigns } from "@/lib/db/schema";
import type { RecoveryFilters, RecoveryPreviewMember } from "@/lib/recovery/filters";
import { jsonParse } from "@/lib/utils";

export type RecoveryScanCandidate = {
  conversation_id: string;
  contact_id: number | null;
  contact_name: string;
  conv_status: string;
  inbox_id: number | null;
  stage: string | null;
  labels: string[];
};

export type RecoveryScanCheckpoint = {
  scanRunId: string;
  scanMode: "fresh" | "append";
  mergePolicy: "replace" | "merge";
  filters: RecoveryFilters;
  excludeConversationIds: string[];
  candidates: RecoveryScanCandidate[];
  nextIndex: number;
  scored: { score: number; member: RecoveryPreviewMember }[];
  skippedNoText: number;
  skippedHeuristic: number;
  listed: number;
  startedAt: string;
};

export function parseRecoveryScanCheckpoint(raw: unknown): RecoveryScanCheckpoint | null {
  if (!raw || typeof raw !== "object") return null;
  const root = raw as Record<string, unknown>;
  const c = (root.checkpoint ?? raw) as Record<string, unknown>;
  if (!c || typeof c !== "object") return null;
  if (!Array.isArray(c.candidates) || typeof c.scanRunId !== "string") return null;
  return c as unknown as RecoveryScanCheckpoint;
}

export async function readRecoveryScanCheckpoint(
  campaignId: string,
): Promise<RecoveryScanCheckpoint | null> {
  const [row] = await getDb()
    .select({ scanProgressJson: recoveryCampaigns.scanProgressJson })
    .from(recoveryCampaigns)
    .where(eq(recoveryCampaigns.id, campaignId))
    .limit(1);
  if (!row?.scanProgressJson) return null;
  return parseRecoveryScanCheckpoint(jsonParse(row.scanProgressJson, null));
}

export async function writeRecoveryScanCheckpoint(
  campaignId: string,
  checkpoint: RecoveryScanCheckpoint,
): Promise<void> {
  const db = getDb();
  const [row] = await db
    .select({ scanProgressJson: recoveryCampaigns.scanProgressJson })
    .from(recoveryCampaigns)
    .where(eq(recoveryCampaigns.id, campaignId))
    .limit(1);
  const prev = jsonParse<Record<string, unknown>>(row?.scanProgressJson, {});
  await db
    .update(recoveryCampaigns)
    .set({
      scanProgressJson: JSON.stringify({ ...prev, checkpoint }),
    })
    .where(eq(recoveryCampaigns.id, campaignId));
}
