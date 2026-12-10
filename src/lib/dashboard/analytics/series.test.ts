import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildWeeklySeries, weekStartUtc } from "@/lib/dashboard/analytics/series";

describe("analytics series", () => {
  it("weekStartUtc is Monday", () => {
    assert.equal(weekStartUtc("2025-12-10T15:00:00.000Z"), "2025-12-08");
  });

  it("buildWeeklySeries buckets first touch", () => {
    const firstHandledAt = new Map([
      ["1", "2025-12-09T12:00:00.000Z"],
      ["2", "2025-12-10T12:00:00.000Z"],
    ]);
    const firstPaidAt = new Map([["1", "2025-12-11T12:00:00.000Z"]]);
    const revenue = new Map([["2025-12-08", 50]]);
    const weekly = buildWeeklySeries({
      weekStarts: ["2025-12-08", "2025-12-01"],
      firstHandledAt,
      firstPaidAt,
      paidEventsInWeek: revenue,
    });
    assert.equal(weekly[0]?.attended, 2);
    assert.equal(weekly[0]?.paid, 1);
    assert.equal(weekly[0]?.revenue, 50);
  });
});