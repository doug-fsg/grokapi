import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildRecoveryInsights,
  manytalksConversationUrl,
} from "@/lib/recovery/member-insights";

describe("manytalksConversationUrl", () => {
  it("monta URL do painel", () => {
    const url = manytalksConversationUrl(
      "https://app.manytalks.com.br/",
      41,
      "92831",
    );
    assert.equal(
      url,
      "https://app.manytalks.com.br/app/accounts/41/conversations/92831",
    );
  });
});

describe("buildRecoveryInsights", () => {
  it("resume recusa no texto", () => {
    const r = buildRecoveryInsights({
      how: "texto (recusa/desistir)",
      outcome: "nao_fechou",
      stage: null,
      labels: [],
      conv_status: "resolved",
      lost_opportunity: true,
    });
    assert.match(r.loss_summary, /recusa|encerrada/i);
    assert.match(r.approach_hint, /Valide|empatia/i);
  });
});