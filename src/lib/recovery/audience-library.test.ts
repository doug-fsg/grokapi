import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildAudienceLibraryContract } from "@/lib/recovery/audience-library";

describe("buildAudienceLibraryContract", () => {
  it("expõe URLs de índice e template paginado", () => {
    const c = buildAudienceLibraryContract();
    assert.match(c.audiences_index_url, /\/api\/library\/v1\/audiences$/);
    assert.match(c.members_url_template, /\{audience_id\}/);
    assert.match(c.members_url_template, /\{offset\}/);
    assert.ok(c.workflow.length >= 3);
  });
});