import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  daysInMonth,
  isoInMonth,
  parseMonthKey,
  shiftMonth,
} from "@/lib/dashboard/analytics/period";

describe("dashboard period", () => {
  it("parse month key", () => {
    assert.equal(parseMonthKey("2025-12"), "2025-12");
    assert.equal(parseMonthKey("2025-13"), null);
  });

  it("days in month", () => {
    assert.equal(daysInMonth("2025-02").length, 28);
    assert.equal(daysInMonth("2025-12").length, 31);
  });

  it("shift month", () => {
    assert.equal(shiftMonth("2025-12", 1), "2026-01");
    assert.equal(shiftMonth("2025-01", -1), "2024-12");
  });

  it("iso in month uses America/Sao_Paulo day", () => {
    assert.equal(isoInMonth("2025-12-10T02:00:00.000Z", "2025-12"), true);
  });
});