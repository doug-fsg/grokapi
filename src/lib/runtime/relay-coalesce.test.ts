import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { describe, it, test } from "node:test";
import { eq } from "drizzle-orm";
import { createGrokbot } from "@/lib/admin/grokbot-service";
import { upsertDelayedJob } from "@/lib/jobs/queue";
import { getDb } from "@/lib/db";
import { grokbotsConfig, grokbotsManifestSnapshots, jobs, relayCoalesceBuffers } from "@/lib/db/schema";
import {
  bufferClientRelayForward,
  flushDueRelayCoalesceBuffers,
  flushRelayCoalesce,
  mergeCoalesceDrafts,
  type RelayCoalesceDraft,
} from "./relay-coalesce";
import { mergeRelayContents, nextRelayFlushAt, RELAY_COALESCE_MS } from "./relay-coalesce-config";

const baseDraft = (conversationId: string, overrides: Partial<RelayCoalesceDraft> = {}): RelayCoalesceDraft => ({
  account_id: 1,
  inbox_id: 2,
  contact_id: 10,
  contact_name: "Ana",
  status: "open",
  message_id: "m1",
  content: "bom dia",
  message_ids: ["m1"],
  labels: [],
  contact_snapshot: {
    conversationId,
    contactId: 10,
    contactName: "Ana",
    convStatus: "open",
    labels: [],
    inboxId: 2,
  },
  ...overrides,
});

describe("relay coalesce conteúdo", () => {
  it("junta mensagens distintas com quebra de linha", () => {
    assert.equal(mergeRelayContents("bom dia", "Tudobem?"), "bom dia\nTudobem?");
  });

  it("não duplica se a segunda já estava contida", () => {
    assert.equal(mergeRelayContents("bom dia\nTudobem?", "Tudobem?"), "bom dia\nTudobem?");
  });

  it("agenda flush após a janela", () => {
    const t0 = Date.parse("2026-12-10T12:00:00.000Z");
    assert.equal(nextRelayFlushAt(t0), new Date(t0 + RELAY_COALESCE_MS).toISOString());
  });

  it("mergeCoalesceDrafts acumula ids e mantém última mensagem", () => {
    const merged = mergeCoalesceDrafts(
      baseDraft("99", { message_id: "m1", message_ids: ["m1"], content: "bom dia" }),
      baseDraft("99", { message_id: "m2", message_ids: ["m2"], content: "Tudobem?" }),
    );
    assert.equal(merged.message_id, "m2");
    assert.deepEqual(merged.message_ids.sort(), ["m1", "m2"]);
    assert.equal(merged.content, "bom dia\nTudobem?");
  });
});

test("integração SQLite: buffer, flush, job running e falha de forward", async (t) => {
  mkdirSync(".tmp", { recursive: true });
  const directory = mkdtempSync(".tmp/relay-coalesce-");
  const filename = `${directory}/test.sqlite`;
  t.after(() => {
    getDb().$client.close();
    try {
      for (const suffix of ["-wal", "-shm", ""]) rmSync(filename + suffix, { force: true });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (process.platform !== "win32" || !["EPERM", "EBUSY"].includes(code ?? "")) throw err;
    }
  });
  process.env.DATABASE_URL = `file:./${filename}`;
  process.env.MASTER_ENCRYPTION_KEY = "test-only-encryption-key";
  process.env.MANYTALKS_BASE = "https://manytalks.test";
  execFileSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"]);

  const { id: grokbotId } = await createGrokbot({ name: "Coalesce", manytalksAccountId: 901 });
  const conversationId = "99";
  const db = getDb();
  await db
    .update(grokbotsConfig)
    .set({
      outboundWebhookUrl: "https://relay.test/hook",
      outboundWebhookSecret: "crsr_test",
      outboundWebhookConfiguredAt: new Date().toISOString(),
    })
    .where(eq(grokbotsConfig.grokbotId, grokbotId));

  await db.insert(grokbotsManifestSnapshots).values({
    id: crypto.randomUUID(),
    grokbotId,
    version: 1,
    etag: '"t"',
    compiledJson: JSON.stringify({
      schema_version: "1.0",
      grokbot: { id: grokbotId, name: "Coalesce", enabled: true },
      manytalks: { account_id: 901, enabled_inbox_ids: [2] },
    }),
    publishedAt: new Date().toISOString(),
  });

  const forwards: string[] = [];
  let forwardOk = true;
  t.mock.method(globalThis, "fetch", async (_input: unknown, init?: RequestInit) => {
    forwards.push(String(init?.body ?? ""));
    return new Response(forwardOk ? "ok" : "fail", {
      status: forwardOk ? 200 : 503,
    });
  });

  await bufferClientRelayForward({
    grokbotId,
    conversationId,
    draft: baseDraft(conversationId, { message_id: "m1", message_ids: ["m1"], content: "bom dia" }),
  });
  await bufferClientRelayForward({
    grokbotId,
    conversationId,
    draft: baseDraft(conversationId, { message_id: "m2", message_ids: ["m2"], content: "Tudobem?" }),
  });

  const rowId = `${grokbotId}:${conversationId}`;
  const [buf] = await db.select().from(relayCoalesceBuffers).where(eq(relayCoalesceBuffers.id, rowId));
  assert.ok(buf);
  assert.equal(JSON.parse(buf.draftJson).content, "bom dia\nTudobem?");

  const jobId = `flush_relay:${grokbotId}:${conversationId}`;
  await upsertDelayedJob(jobId, "flush_relay_coalesce", { grokbotId, conversationId }, "2026-01-01T00:00:00.000Z");
  await db.update(jobs).set({ status: "running" }).where(eq(jobs.id, jobId));
  await upsertDelayedJob(jobId, "flush_relay_coalesce", { grokbotId, conversationId }, "2026-12-31T00:00:00.000Z");
  const [runningJob] = await db.select().from(jobs).where(eq(jobs.id, jobId));
  assert.equal(runningJob?.status, "running");
  assert.equal(runningJob?.runAt, "2026-01-01T00:00:00.000Z");

  await db
    .update(relayCoalesceBuffers)
    .set({ flushAt: new Date(Date.now() - 1_000).toISOString() })
    .where(eq(relayCoalesceBuffers.id, rowId));

  const flushed = await flushRelayCoalesce(grokbotId, conversationId);
  assert.equal(flushed.forwarded, true);
  assert.equal(forwards.length, 1);
  assert.match(forwards[0]!, /"message_id":"m2"/);
  assert.match(forwards[0]!, /Tudobem/);

  forwards.length = 0;
  await db.insert(relayCoalesceBuffers).values({
    id: `${grokbotId}:scan`,
    grokbotId,
    conversationId: "scan",
    flushAt: new Date(Date.now() - 2_000).toISOString(),
    draftJson: JSON.stringify(baseDraft("scan", { message_id: "s1", content: "due scan" })),
  });
  const scanned = await flushDueRelayCoalesceBuffers();
  assert.equal(scanned, 1);
  assert.equal(forwards.length, 1);

  forwardOk = false;
  forwards.length = 0;
  await db.insert(relayCoalesceBuffers).values({
    id: `${grokbotId}:fail`,
    grokbotId,
    conversationId: "fail",
    flushAt: new Date(Date.now() - 1_000).toISOString(),
    draftJson: JSON.stringify(baseDraft("fail", { content: "retry me" })),
  });
  const failed = await flushRelayCoalesce(grokbotId, "fail");
  assert.equal(failed.restored, true);
  const [restored] = await db
    .select()
    .from(relayCoalesceBuffers)
    .where(eq(relayCoalesceBuffers.id, `${grokbotId}:fail`));
  assert.ok(restored);
  assert.equal(JSON.parse(restored.draftJson).content, "retry me");
  assert.equal(forwards.length, 1);
});