import { and, eq, sql } from "drizzle-orm";
import { getDb, resetDbConnection } from "@/lib/db";
import { withSqliteRetry } from "@/lib/db/sqlite-busy";
import { jobs } from "@/lib/db/schema";
import { nowIso } from "@/lib/utils";

const writeRetry = { onBusy: resetDbConnection };

export async function enqueueJob(type: string, payload: unknown, runAt = nowIso(), id: string = crypto.randomUUID()) {
  return withSqliteRetry(async () => {
    const db = getDb();
    await db.insert(jobs).values({
      id,
      type,
      payloadJson: JSON.stringify(payload),
      status: "pending",
      runAt,
      attempts: 0,
      createdAt: nowIso(),
    }).onConflictDoNothing();
    return id;
  }, writeRetry);
}

/** Reagenda job fixo (debounce de relay) sem duplicar na fila. */
export async function upsertDelayedJob(
  id: string,
  type: string,
  payload: unknown,
  runAt: string,
) {
  return withSqliteRetry(async () => {
    const db = getDb();
    const [existing] = await db
      .select({ status: jobs.status })
      .from(jobs)
      .where(eq(jobs.id, id))
      .limit(1);
    if (existing?.status === "running") {
      return id;
    }
    const payloadJson = JSON.stringify(payload);
    await db
      .insert(jobs)
      .values({
        id,
        type,
        payloadJson,
        status: "pending",
        runAt,
        attempts: 0,
        createdAt: nowIso(),
      })
      .onConflictDoUpdate({
        target: jobs.id,
        set: {
          type,
          payloadJson,
          status: "pending",
          runAt,
          lastError: null,
        },
      });
    return id;
  }, writeRetry);
}

export async function claimPendingJobs(limit = 5) {
  return withSqliteRetry(async () => {
    const db = getDb();
    const claimed: (typeof jobs.$inferSelect)[] = [];
    for (let n = 0; n < limit; n++) {
      const now = nowIso();
      const updated = await db
        .update(jobs)
        .set({
          status: "running",
          runAt: now,
          attempts: sql`${jobs.attempts} + 1`,
        })
        .where(
          sql`${jobs.id} = (
            SELECT ${jobs.id} FROM ${jobs}
            WHERE ${jobs.status} = 'pending' AND ${jobs.runAt} <= ${now}
            ORDER BY ${jobs.runAt}
            LIMIT 1
          ) AND ${jobs.status} = 'pending'`,
        )
        .returning();
      if (!updated[0]) break;
      claimed.push(updated[0]);
    }
    return claimed;
  }, writeRetry);
}

export async function touchJobHeartbeat(id: string) {
  await withSqliteRetry(
    () => getDb().update(jobs).set({ runAt: nowIso() }).where(eq(jobs.id, id)),
    writeRetry,
  );
}

export async function completeJob(id: string) {
  await withSqliteRetry(
    () => getDb().update(jobs).set({ status: "done" }).where(eq(jobs.id, id)),
    writeRetry,
  );
}

export async function failJob(id: string, error: string, retry = true) {
  await withSqliteRetry(async () => {
    const db = getDb();
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    if (retry && (job?.attempts ?? 0) < 5) {
      const delay = Math.min(60, 2 ** (job?.attempts ?? 1)) * 1000;
      const runAt = new Date(Date.now() + delay).toISOString();
      await db
        .update(jobs)
        .set({ status: "pending", lastError: error, runAt })
        .where(eq(jobs.id, id));
      return;
    }
    await db
      .update(jobs)
      .set({ status: "failed", lastError: error })
      .where(eq(jobs.id, id));
  }, writeRetry);
}