import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

process.env.DATABASE_URL = `file:${path.join(mkdtempSync(path.join(tmpdir(), "crm-")), "t.sqlite")}`;

async function migrate() {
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
        if (!/already exists|duplicate column|no such table|no such column/i.test(message)) throw err;
      }
    }
  }
  const now = new Date().toISOString();
  await client.execute({
    sql: `INSERT INTO grokbots (id, name, enabled, manytalks_account_id, manytalks_base, manifest_version, created_at, updated_at)
          VALUES ('bot-a', 'A', 1, 11, 'https://app.manytalks.com.br', 1, ?, ?),
                 ('bot-b', 'B', 1, 22, 'https://app.manytalks.com.br', 1, ?, ?)`,
    args: [now, now, now, now],
  });
}

describe("crm follow-up por grokbot", () => {
  it("bot B não vê lead do bot A", async () => {
    await migrate();
    const { crmForBot } = await import("@/lib/crm/store");
    const conv = "99001";
    const a = crmForBot("bot-a");
    const b = crmForBot("bot-b");
    await a.touchFromMessage({
      conversationId: conv,
      contactId: 1,
      contactName: "Maria",
      from: "client",
    });
    await a.updateLead(conv, { summary_notes: "só bot A", temperature: "quente" });
    assert.equal(await b.loadByConversation(conv), null);
    const leadA = await a.loadByConversation(conv);
    assert.equal(leadA?.summary_notes, "só bot A");
    await a.logAction(conv, {
      tipo: "follow_up",
      initiated_by: "bot",
      what_done: "Retomou conversa",
      next_step: "Aguardar resposta",
    });
    const acts = await a.listActions(1, 10);
    assert.equal(acts.total, 1);
    assert.equal(acts.items[0]?.what_done, "Retomou conversa");
  });
});