import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { recoveryCampaigns } from "@/lib/db/schema";
import { campaignStats } from "@/lib/recovery/campaign-store";

export type RecoveryBotStatus = {
  campaign_id: string;
  name: string;
  status: string;
  scan_status: string | null;
  scan_error: string | null;
  member_count: number;
  active_public_count: number;
} | null;

export async function getRecoveryStatusByBot(
  grokbotIds: string[],
): Promise<Record<string, RecoveryBotStatus>> {
  if (!grokbotIds.length) return {};
  const db = getDb();
  const rows = await db
    .select()
    .from(recoveryCampaigns)
    .where(inArray(recoveryCampaigns.grokbotId, grokbotIds))
    .orderBy(desc(recoveryCampaigns.updatedAt));

  const out: Record<string, RecoveryBotStatus> = {};
  for (const id of grokbotIds) {
    const prefer =
      rows.find((r) => r.grokbotId === id && r.status === "active") ??
      rows.find((r) => r.grokbotId === id && r.scanStatus === "running") ??
      rows.find((r) => r.grokbotId === id);
    if (!prefer) {
      out[id] = null;
      continue;
    }
    const stats = await campaignStats(prefer.id);
    const activeCount = rows.filter((r) => r.grokbotId === id && r.status === "active").length;
    out[id] = {
      campaign_id: prefer.id,
      name: prefer.name ?? "Público",
      status: prefer.status,
      scan_status: prefer.scanStatus,
      scan_error: prefer.scanError,
      member_count: stats.total,
      active_public_count: activeCount,
    };
  }
  return out;
}