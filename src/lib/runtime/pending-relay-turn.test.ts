import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  REPLY_OVERDUE_FIRST_MS,
  REPLY_OVERDUE_SECOND_GAP_MS,
  REPLY_OVERDUE_THIRD_GAP_MS,
  canClaimNudge,
  firstNudgeAt,
  scheduleAfterNudge,
} from "./reply-overdue-config";
import { isPublicOutgoingMessage } from "./turn-context";

describe("reply_overdue intervalos", () => {
  const t0 = Date.parse("2026-12-10T12:00:00.000Z");

  it("primeiro aviso 3 min após o forward", () => {
    assert.equal(firstNudgeAt(t0), new Date(t0 + REPLY_OVERDUE_FIRST_MS).toISOString());
  });

  it("após 1 e 2 avança; após 3 esgota", () => {
    const a = scheduleAfterNudge(1, t0);
    assert.equal(a.status, "pending");
    assert.equal(a.nextNudgeAt, new Date(t0 + REPLY_OVERDUE_SECOND_GAP_MS).toISOString());
    const b = scheduleAfterNudge(2, t0);
    assert.equal(b.nextNudgeAt, new Date(t0 + REPLY_OVERDUE_THIRD_GAP_MS).toISOString());
    const c = scheduleAfterNudge(3, t0);
    assert.equal(c.status, "exhausted");
    assert.equal(c.nextNudgeAt, null);
  });
});

describe("outgoing público ManyTalks", () => {
  it("fecha turno só em outgoing não privado", () => {
    assert.equal(isPublicOutgoingMessage({ message_type: "outgoing", private: false }), true);
    assert.equal(isPublicOutgoingMessage({ message_type: 1 }), true);
    assert.equal(isPublicOutgoingMessage({ message_type: "incoming" }), false);
    assert.equal(isPublicOutgoingMessage({ message_type: 2 }), false);
    assert.equal(isPublicOutgoingMessage({ message_type: "outgoing", private: true }), false);
  });
});

describe("claim não reenvia se já respondeu", () => {
  it("só status pending permite o UPDATE de claim", () => {
    assert.equal(canClaimNudge("pending"), true);
    assert.equal(canClaimNudge("replied"), false);
    assert.equal(canClaimNudge("superseded"), false);
  });
});
