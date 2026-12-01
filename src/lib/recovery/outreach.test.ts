import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldSkipProactiveForStatus } from "@/lib/recovery/outreach";

describe("shouldSkipProactiveForStatus", () => {
  it("não reabre resolved", () => {
    assert.equal(shouldSkipProactiveForStatus("resolved"), "resolved");
    assert.equal(shouldSkipProactiveForStatus("Resolved"), "resolved");
  });

  it("envia em open e pending", () => {
    assert.equal(shouldSkipProactiveForStatus("open"), null);
    assert.equal(shouldSkipProactiveForStatus("pending"), null);
  });

  it("pula outros status", () => {
    assert.equal(shouldSkipProactiveForStatus("snoozed"), "not_open_status");
  });
});