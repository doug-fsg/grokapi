import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { crmLeadStale, crmSyncRecommended } from "@/lib/crm/sync-policy";

describe("crm sync policy", () => {
  it("stale quando cliente falou depois da última gravação", () => {
    assert.equal(
      crmLeadStale({
        lastMessageFrom: "client",
        lastMessageAt: "2026-01-02T12:00:00.000Z",
        crmUpdatedAt: "2026-01-02T11:00:00.000Z",
        summaryNotes: "x",
      }),
      true,
    );
  });

  it("não recomenda sync antes do intervalo mínimo", () => {
    process.env.CRM_UPDATE_MIN_INTERVAL_MINUTES = "15";
    const now = Date.now();
    const msgAt = new Date(now - 60_000).toISOString();
    const crmAt = new Date(now - 5 * 60_000).toISOString();
    assert.equal(
      crmSyncRecommended({
        lastMessageFrom: "client",
        lastMessageAt: msgAt,
        crmUpdatedAt: crmAt,
        summaryNotes: "já tem resumo",
      }),
      false,
    );
  });

  it("recomenda na primeira ficha sem resumo", () => {
    assert.equal(
      crmSyncRecommended({
        lastMessageFrom: "client",
        lastMessageAt: new Date().toISOString(),
        crmUpdatedAt: null,
        summaryNotes: null,
      }),
      true,
    );
  });
});