import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

process.env.DATABASE_URL = `file:${path.join(mkdtempSync(path.join(tmpdir(), "nudge-")), "t.sqlite")}`;

describe("pending_relay_turns no SQLite", () => {
  it("supersede, resolve e claim não reenviam turno já respondido", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const { createClient } = await import("@libsql/client");
    const client = createClient({ url: process.env.DATABASE_URL! });
    const dir = path.resolve("drizzle");
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      const statements = readFileSync(path.join(dir, file), "utf8")
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const stmt of statements) {
        try {
          await client.execute(stmt);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          if (!/already exists|duplicate column|no such table/i.test(message)) throw err;
        }
      }
    }
    const now = new Date().toISOString();
    await client.execute({
      sql: `INSERT INTO grokbots (id, name, enabled, manytalks_account_id, manytalks_base, manifest_version, created_at, updated_at)
            VALUES ('bot-1', 't', 1, 1, 'https://app.manytalks.com.br', 1, ?, ?)`,
      args: [now, now],
    });

    const { openPendingTurn, resolvePendingTurn, runReplyOverdueScan } = await import(
      "./pending-relay-turn"
    );
    const { getDb } = await import("@/lib/db");
    const { pendingRelayTurns } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");

    const old = new Date(Date.now() - 10 * 60_000).toISOString();
    const first = await openPendingTurn({
      grokbotId: "bot-1",
      conversationId: "17903",
      messageId: "m1",
      contactId: 1,
      contactName: "Ana",
      inboxId: 7,
      content: "oi",
      forwardedAt: old,
    });
    const second = await openPendingTurn({
      grokbotId: "bot-1",
      conversationId: "17903",
      messageId: "m2",
      contactId: 1,
      contactName: "Ana",
      inboxId: 7,
      content: "ainda aí",
      forwardedAt: old,
    });

    const db = getDb();
    const rows = await db.select().from(pendingRelayTurns).where(eq(pendingRelayTurns.grokbotId, "bot-1"));
    const a = rows.find((r) => r.id === first);
    const b = rows.find((r) => r.id === second);
    assert.equal(a?.status, "superseded");
    assert.equal(b?.status, "pending");
    assert.equal(b?.nudgeCount, 0);
    assert.ok(b?.nextNudgeAt && b.nextNudgeAt <= new Date().toISOString());

    await resolvePendingTurn("bot-1", "17903", "send_reply");
    const scan = await runReplyOverdueScan();
    assert.equal(scan.sent, 0);
    const after = await db.select().from(pendingRelayTurns).where(eq(pendingRelayTurns.id, second));
    assert.equal(after[0]?.status, "replied");
    assert.equal(after[0]?.nudgeCount, 0);

    const dueId = await openPendingTurn({
      grokbotId: "bot-1",
      conversationId: "200",
      messageId: "m3",
      contactId: null,
      contactName: null,
      inboxId: 7,
      content: "pix",
      forwardedAt: old,
    });
    const nudged = await runReplyOverdueScan();
    assert.equal(nudged.sent, 0);
    const claimed = await db.select().from(pendingRelayTurns).where(eq(pendingRelayTurns.id, dueId));
    assert.equal(claimed[0]?.status, "pending");
    assert.equal(claimed[0]?.nudgeCount, 1);
    assert.ok(claimed[0]?.nextNudgeAt && claimed[0].nextNudgeAt > new Date().toISOString());

    const again = await runReplyOverdueScan();
    assert.equal(again.sent, 0);
    const still = await db.select().from(pendingRelayTurns).where(eq(pendingRelayTurns.id, dueId));
    assert.equal(still[0]?.nudgeCount, 1);
  });
});
