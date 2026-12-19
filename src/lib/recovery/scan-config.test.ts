import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { recoveryListCap, recoveryListMax, recoveryBatchSize } from "@/lib/recovery/scan-config";

describe("recovery scan config", () => {
  it("mantém teto padrão 2000 sem env", () => {
    const prev = process.env.RECOVERY_LIST_MAX;
    delete process.env.RECOVERY_LIST_MAX;
    assert.equal(recoveryListMax(), 2000);
    if (prev !== undefined) process.env.RECOVERY_LIST_MAX = prev;
  });

  it("lista no máximo o teto configurado", () => {
    const cap = recoveryListCap({
      useHeuristic: true,
      maxConversations: 200,
      excludeCount: 0,
    });
    assert.ok(cap <= recoveryListMax());
    assert.ok(cap >= 400);
  });

  it("lote padrão cabe no worker", () => {
    const prev = process.env.RECOVERY_BATCH_SIZE;
    delete process.env.RECOVERY_BATCH_SIZE;
    assert.equal(recoveryBatchSize(), 40);
    if (prev !== undefined) process.env.RECOVERY_BATCH_SIZE = prev;
  });
});
