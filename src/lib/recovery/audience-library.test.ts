import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildAudienceLibraryContract,
  toAudienceSlimMember,
  type RuntimeAudienceMember,
} from "@/lib/recovery/audience-library";

describe("toAudienceSlimMember", () => {
  it("achata recovery/outreach para o webhook", () => {
    const full: RuntimeAudienceMember = {
      conversation_id: "1",
      contact_id: 2,
      contact_name: "Ana",
      conv_status: "resolved",
      inbox_id: 3,
      conversation_url: "https://x",
      labels: [],
      kanban_stage: null,
      recovery: {
        outcome: "nao_fechou",
        how: "proposta",
        loss_summary: "ctx",
        approach_hint: "dica",
        last_client_snippet: null,
        had_proposal: true,
        lost_opportunity: true,
      },
      outreach: { can_proactive_now: false, skip_reason: "resolved" },
    };
    const slim = toAudienceSlimMember(full);
    assert.equal(slim.approach_hint, "dica");
    assert.equal(slim.can_proactive_now, false);
    assert.equal(slim.outcome, "nao_fechou");
  });
});

describe("buildAudienceLibraryContract", () => {
  it("expõe URLs de índice e template paginado", () => {
    const c = buildAudienceLibraryContract();
    assert.match(c.audiences_index_url, /\/api\/library\/v1\/audiences$/);
    assert.match(c.members_url_template, /\{audience_id\}/);
    assert.match(c.members_url_template, /\{offset\}/);
    assert.ok(c.workflow.length >= 3);
  });
});