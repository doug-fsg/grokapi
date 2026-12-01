import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchesLoseCrm, matchesWin } from "@/lib/recovery/conv-meta";

describe("matchesWin / matchesLoseCrm", () => {
  const conv = {
    labels: ["perdido", "comercial"],
    meta: { pipeline_position: { stage_id: "Perdido" } },
  };

  it("exclui wins por etiqueta", () => {
    assert.equal(matchesWin(conv, ["ganho"], []), false);
    assert.equal(matchesWin(conv, ["perdido"], []), true);
  });

  it("crm any: etiqueta ou estágio", () => {
    assert.equal(matchesLoseCrm(conv, ["perdido"], [], "any"), true);
    assert.equal(matchesLoseCrm(conv, [], ["Perdido"], "any"), true);
    assert.equal(matchesLoseCrm(conv, ["x"], ["y"], "any"), false);
  });

  it("crm all: etiqueta e estágio", () => {
    assert.equal(matchesLoseCrm(conv, ["perdido"], ["Perdido"], "all"), true);
    assert.equal(matchesLoseCrm(conv, ["perdido"], ["Ganho"], "all"), false);
  });
});