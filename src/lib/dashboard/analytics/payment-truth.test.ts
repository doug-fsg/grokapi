import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkoutCoveredByEvents,
  dedupePaymentEvents,
  mergeCheckoutPaid,
  summarizePaidFromEvents,
  ticketMedioFromFacts,
} from "@/lib/dashboard/analytics/payment-truth";

describe("payment-truth", () => {
  it("dedupe keeps paid over pending for same paymentId", () => {
    const rows = dedupePaymentEvents([
      {
        asaasEventId: "a1",
        paymentId: "pay_1",
        status: "PENDING",
        amount: "100.00",
        conversationId: "42",
        createdAt: "2025-01-01T10:00:00.000Z",
      },
      {
        asaasEventId: "a2",
        paymentId: "pay_1",
        status: "RECEIVED",
        amount: "100.00",
        conversationId: "42",
        createdAt: "2025-01-02T10:00:00.000Z",
      },
    ]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.status, "RECEIVED");
  });

  it("summarize counts conversations not raw events", () => {
    const facts = summarizePaidFromEvents([
      {
        asaasEventId: "e1",
        paymentId: "p1",
        status: "PAID",
        amount: "50",
        conversationId: "10",
        createdAt: "2025-02-01T12:00:00.000Z",
      },
      {
        asaasEventId: "e2",
        paymentId: "p2",
        status: "PAID",
        amount: "70",
        conversationId: "10",
        createdAt: "2025-02-02T12:00:00.000Z",
      },
      {
        asaasEventId: "e3",
        paymentId: null,
        status: "PAID",
        amount: "30",
        conversationId: null,
        createdAt: "2025-02-03T12:00:00.000Z",
      },
    ]);
    assert.equal(facts.paidPayments, 3);
    assert.equal(facts.paidConversations, 1);
    assert.equal(facts.revenue, 150);
    assert.equal(facts.orphanPaidPayments, 1);
    assert.equal(ticketMedioFromFacts(facts), 150);
  });

  it("merge checkout skips when event already mirrors checkout id", () => {
    assert.equal(checkoutCoveredByEvents("chk_9", ["mp:checkout:chk_9"]), true);
    const base = summarizePaidFromEvents([
      {
        asaasEventId: "mp:checkout:chk_9",
        paymentId: "x",
        status: "PAID",
        amount: "99",
        conversationId: "7",
        createdAt: "2025-03-01T00:00:00.000Z",
      },
    ]);
    const merged = mergeCheckoutPaid(
      base,
      [
        {
          id: "chk_9",
          conversationId: "7",
          amountCents: 9900,
          paidAt: Date.parse("2025-03-01T00:00:00.000Z"),
        },
      ],
      ["mp:checkout:chk_9"],
    );
    assert.equal(merged.revenue, 99);
    assert.equal(merged.paidPayments, 1);
  });
});