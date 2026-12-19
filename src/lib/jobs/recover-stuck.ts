import { and, eq, inArray, lt, notInArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { recoveryScanStuckMs } from "@/lib/recovery/scan-config";

const PAYMENT_JOB_TYPES = [
  "process_mercado_pago_payment",
  "process_asaas_checkout",
  "process_checkout_paid_actions",
] as const;

const LONG_RUNNING_TYPES = ["run_recovery_outreach"] as const;

const STUCK_MESSAGE = "Reagendado: job running expirou (timeout)";

/** Requeue de jobs órfãos em `running` (worker morto / SQLITE_BUSY). `scan_win_patterns` usa recoverStuckScanJobs. */
export async function recoverStuckRunningJobs() {
  const db = getDb();
  const now = Date.now();

  await db
    .update(jobs)
    .set({ status: "pending", lastError: STUCK_MESSAGE })
    .where(
      and(
        eq(jobs.status, "running"),
        inArray(jobs.type, [...PAYMENT_JOB_TYPES]),
        lt(jobs.runAt, new Date(now - 3 * 60_000).toISOString()),
      ),
    );

  await db
    .update(jobs)
    .set({ status: "pending", lastError: STUCK_MESSAGE })
    .where(
      and(
        eq(jobs.status, "running"),
        inArray(jobs.type, [...LONG_RUNNING_TYPES]),
        lt(jobs.runAt, new Date(now - 8 * 60_000).toISOString()),
      ),
    );

  await db
    .update(jobs)
    .set({ status: "pending", lastError: STUCK_MESSAGE })
    .where(
      and(
        eq(jobs.status, "running"),
        eq(jobs.type, "build_recovery_cohort"),
        lt(jobs.runAt, new Date(now - recoveryScanStuckMs()).toISOString()),
      ),
    );

  await db
    .update(jobs)
    .set({ status: "pending", lastError: STUCK_MESSAGE })
    .where(
      and(
        eq(jobs.status, "running"),
        notInArray(jobs.type, [
          ...PAYMENT_JOB_TYPES,
          ...LONG_RUNNING_TYPES,
          "build_recovery_cohort",
          "scan_win_patterns",
        ]),
        lt(jobs.runAt, new Date(now - 5 * 60_000).toISOString()),
      ),
    );
}