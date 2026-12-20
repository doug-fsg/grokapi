import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseRecoveryInboxOptions,
  recoveryInboxKind,
} from "@/lib/recovery/account-inboxes";

describe("recovery account inboxes", () => {
  it("reconhece WhatsApp e API pelo channel_type", () => {
    assert.equal(recoveryInboxKind({ channel_type: "Channel::Whatsapp" }), "whatsapp");
    assert.equal(recoveryInboxKind({ channel_type: "Channel::Api" }), "api");
    assert.equal(recoveryInboxKind({ channel_type: "Channel::WebWidget" }), null);
  });

  it("lista só WA/API e marca as do bot", () => {
    const list = parseRecoveryInboxOptions(
      {
        payload: [
          { id: 1, name: "Zap", channel_type: "Channel::Whatsapp" },
          { id: 2, name: "Site", channel_type: "Channel::WebWidget" },
          { id: 3, name: "API", channel_type: "Channel::Api" },
        ],
      },
      new Set([1]),
    );
    assert.equal(list.length, 2);
    assert.equal(list[0]?.id, 1);
    assert.equal(list[0]?.configured, true);
    assert.equal(list[1]?.kind, "api");
    assert.equal(list[1]?.configured, false);
  });
});
