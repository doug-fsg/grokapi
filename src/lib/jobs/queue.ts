import { and, eq, lte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { nowIso } from "@/lib/utils";

export async function enqueueJob(type: string, payload: unknown, runAt = nowIso(), id: string = crypto.randomUUID()) {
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
}

export async function claimPendingJobs(limit = 5) {
  const db = getDb();
  const claimed: (typeof jobs.$inferSelect)[] = [];
  for (let n = 0; n < limit; n++) {
    const [job] = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.status, "pending"), lte(jobs.runAt, nowIso())))
      .orderBy(jobs.runAt)
      .limit(1);
    if (!job) break;

    const updated = await db
      .update(jobs)
      .set({ status: "running", runAt: nowIso(), attempts: job.attempts + 1 })
      .where(and(eq(jobs.id, job.id), eq(jobs.status, "pending")))
      .returning();
    if (updated[0]) claimed.push(updated[0]);
  }
  return claimed;
}

export async function completeJob(id: string) {
  await getDb().update(jobs).set({ status: "done" }).where(eq(jobs.id, id));
}

export async function failJob(id: string, error: string, retry = true) {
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
}
