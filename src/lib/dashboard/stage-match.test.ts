import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { negotiationStageLabel, stageMatchesFilter } from "@/lib/dashboard/conversation-row";

describe("dashboard stage filter", () => {
  it("matches kanban stage by name", () => {
    const conv = {
      custom_attributes: { pipeline_position: { stage_id: "Proposta" } },
    };
    assert.equal(negotiationStageLabel(conv, ["Proposta", "Ganho"]), "Proposta");
    assert.equal(stageMatchesFilter(conv, "Proposta", ["Proposta", "Ganho"]), true);
    assert.equal(stageMatchesFilter(conv, "Ganho", ["Proposta", "Ganho"]), false);
  });
});