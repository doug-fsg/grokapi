import assert from "node:assert/strict";
import test from "node:test";
import { logRowSummary } from "@/lib/logs/summary";

test("logRowSummary forward com preview", () => {
  const s = logRowSummary(
    "forward:outbound",
    JSON.stringify({ content_preview: "Olá", from: "client" }),
  );
  assert.match(s, /Olá/);
});

test("logRowSummary turn resolved send_reply", () => {
  const s = logRowSummary(
    "turn:resolved",
    JSON.stringify({
      reason: "send_reply",
      outbound_preview: "Tudo bem!",
      nudges_before_resolve: 1,
    }),
  );
  assert.match(s, /Grok respondeu/);
  assert.match(s, /lembrete/);
});