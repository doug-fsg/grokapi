import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { filterGrokbotsForSession, grokbotVisibleToOperator } from "./operator-access";

describe("operator-access", () => {
  const rows = [
    { id: "a", hiddenFromOperators: false },
    { id: "b", hiddenFromOperators: true },
  ];

  it("operador não vê bots ocultos", () => {
    assert.equal(grokbotVisibleToOperator(true, "operator"), false);
    assert.equal(grokbotVisibleToOperator(false, "operator"), true);
    assert.deepEqual(filterGrokbotsForSession(rows, "operator"), [rows[0]]);
  });

  it("super admin vê todos", () => {
    assert.equal(grokbotVisibleToOperator(true, "super_admin"), true);
    assert.deepEqual(filterGrokbotsForSession(rows, "super_admin"), rows);
  });
});