import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { jobs, recoveryCampaigns } from "@/lib/db/schema";
import { jsonParse, nowIso } from "@/lib/utils";

export type RecoveryScanJobResult = "done" | "continued" | "paused" | "cancelled";

const ACTIVE_SCAN = ["pending", "running"] as const;
const ACTIVE_JOB = ["pending", "running"] as const;

export class RecoveryScanStopped extends Error {
  readonly reason: "cancelled" | "paused";
  constructor(reason: "cancelled" | "paused") {
    super(reason === "paused" ? "PAUSED" : "CANCELLED");
    this.name = "RecoveryScanStopped";
    this.reason = reason;
  }
}

export function isRecoveryScanStopped(err: unknown): err is RecoveryScanStopped {
  return err instanceof RecoveryScanStopped;
}

export async function readRecoveryScanStatus(campaignId: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ scanStatus: recoveryCampaigns.scanStatus })
    .from(recoveryCampaigns)
    .where(eq(recoveryCampaigns.id, campaignId))
    .limit(1);
  return row?.scanStatus ?? null;
}

export async function assertRecoveryScanContinues(campaignId: string): Promise<void> {
  const status = await readRecoveryScanStatus(campaignId);
  if (status === "cancelled") throw new RecoveryScanStopped("cancelled");
  if (status === "paused") throw new RecoveryScanStopped("paused");
}

export async function cancelRecoveryScanJobs(opts: {
  grokbotId: string;
  campaignId: string;
  reason: string;
}): Promise<number> {
  const db = getDb();
  const rows = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.type, "build_recovery_cohort"), inArray(jobs.status, [...ACTIVE_JOB])));
  let n = 0;
  for (const job of rows) {
    const payload = jsonParse<Record<string, unknown>>(job.payloadJson, {});
    if (String(payload.grokbotId ?? "") !== opts.grokbotId) continue;
    if (String(payload.campaignId ?? "") !== opts.campaignId) continue;
    await db
      .update(jobs)
      .set({ status: "cancelled", lastError: opts.reason.slice(0, 500) })
      .where(eq(jobs.id, job.id));
    n += 1;
  }
  return n;
}

export async function pauseRecoveryScan(opts: {
  grokbotId: string;
  campaignId: string;
}): Promise<void> {
  const status = await readRecoveryScanStatus(opts.campaignId);
  if (!status || !ACTIVE_SCAN.includes(status as (typeof ACTIVE_SCAN)[number])) {
    throw new Error("Não há busca em andamento para pausar.");
  }
  await getDb()
    .update(recoveryCampaigns)
    .set({
      scanStatus: "paused",
      scanError: null,
      updatedAt: nowIso(),
    })
    .where(eq(recoveryCampaigns.id, opts.campaignId));
  await cancelRecoveryScanJobs({
    grokbotId: opts.grokbotId,
    campaignId: opts.campaignId,
    reason: "Pausado pelo operador",
  });
}

export async function resumeRecoveryScan(opts: {
  grokbotId: string;
  campaignId: string;
}): Promise<void> {
  const status = await readRecoveryScanStatus(opts.campaignId);
  if (status !== "paused") {
    throw new Error("A busca não está pausada.");
  }
  const [row] = await getDb()
    .select()
    .from(recoveryCampaigns)
    .where(eq(recoveryCampaigns.id, opts.campaignId))
    .limit(1);
  if (!row) throw new Error("Público não encontrado.");
  await getDb()
    .update(recoveryCampaigns)
    .set({
      scanStatus: "pending",
      scanError: null,
      updatedAt: nowIso(),
    })
    .where(eq(recoveryCampaigns.id, opts.campaignId));
}

export async function cancelRecoveryScan(opts: {
  grokbotId: string;
  campaignId: string;
}): Promise<void> {
  const status = await readRecoveryScanStatus(opts.campaignId);
  if (status !== "pending" && status !== "running" && status !== "paused") {
    throw new Error("Não há busca para cancelar.");
  }
  await getDb()
    .update(recoveryCampaigns)
    .set({
      scanStatus: "cancelled",
      scanError: null,
      scanProgressJson: null,
      updatedAt: nowIso(),
    })
    .where(eq(recoveryCampaigns.id, opts.campaignId));
  await cancelRecoveryScanJobs({
    grokbotId: opts.grokbotId,
    campaignId: opts.campaignId,
    reason: "Cancelado pelo operador",
  });
}

export function recoveryScanIsBusy(status: string | null | undefined): boolean {
  return status === "pending" || status === "running" || status === "paused";
}
