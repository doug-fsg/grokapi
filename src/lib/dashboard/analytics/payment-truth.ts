/** Regras únicas para “pago” e receita — usadas no dashboard e nos testes. */

export type PaymentRow = {
  asaasEventId: string;
  paymentId: string | null;
  status: string | null;
  amount: string | null;
  conversationId: string | null;
  createdAt: string;
};

export type CheckoutPaidRow = {
  id: string;
  conversationId: string;
  amountCents: number;
  paidAt: number;
};

const PAID_STATUS = /^(RECEIVED|CONFIRMED|PAID)$/i;

export function isPaidStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  return PAID_STATUS.test(String(status).trim());
}

function paymentKey(row: PaymentRow): string {
  if (row.paymentId?.trim()) return `pid:${row.paymentId.trim()}`;
  return `evt:${row.asaasEventId}`;
}

function amountNumber(amount: string | null): number {
  const n = Number(amount ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Um pagamento = uma chave (paymentId ou asaasEventId).
 * Se qualquer evento da chave estiver pago, conta como pago (status mais recente prevalece para não-pago).
 */
export function dedupePaymentEvents(rows: PaymentRow[]): PaymentRow[] {
  const byKey = new Map<string, PaymentRow>();
  for (const row of rows) {
    const key = paymentKey(row);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, row);
      continue;
    }
    const prevPaid = isPaidStatus(prev.status);
    const nextPaid = isPaidStatus(row.status);
    if (nextPaid && !prevPaid) {
      byKey.set(key, row);
      continue;
    }
    if (prevPaid === nextPaid && row.createdAt > prev.createdAt) {
      byKey.set(key, row);
    }
  }
  return [...byKey.values()];
}

export type PaidFacts = {
  /** Pagamentos distintos confirmados. */
  paidPayments: number;
  /** Conversas distintas com ≥1 pagamento confirmado. */
  paidConversations: number;
  /** Soma dos valores dos pagamentos confirmados (sem duplicar chave). */
  revenue: number;
  /** Pagamentos confirmados sem conversation_id. */
  orphanPaidPayments: number;
  /** Por conversa: timestamp ISO do primeiro pagamento confirmado. */
  firstPaidAtByConversation: Map<string, string>;
};

export function summarizePaidFromEvents(rows: PaymentRow[]): PaidFacts {
  const deduped = dedupePaymentEvents(rows).filter((r) => isPaidStatus(r.status));
  let revenue = 0;
  let orphanPaidPayments = 0;
  const firstPaidAt = new Map<string, string>();
  const convSet = new Set<string>();

  for (const row of deduped) {
    revenue += amountNumber(row.amount);
    const cid = row.conversationId?.trim();
    if (!cid) {
      orphanPaidPayments += 1;
      continue;
    }
    convSet.add(cid);
    const prev = firstPaidAt.get(cid);
    if (!prev || row.createdAt < prev) firstPaidAt.set(cid, row.createdAt);
  }

  return {
    paidPayments: deduped.length,
    paidConversations: convSet.size,
    revenue,
    orphanPaidPayments,
    firstPaidAtByConversation: firstPaidAt,
  };
}

/** Catálogo grava `asaasEventId` = `{provider}:checkout:{id}` — evita somar duas vezes. */
export function checkoutCoveredByEvents(
  checkoutId: string,
  eventIds: Iterable<string>,
): boolean {
  const needle = `:checkout:${checkoutId}`;
  for (const id of eventIds) {
    if (id.includes(needle)) return true;
  }
  return false;
}

export function mergeCheckoutPaid(
  facts: PaidFacts,
  checkouts: CheckoutPaidRow[],
  eventAsaasIds: string[],
): PaidFacts {
  const firstPaidAt = new Map(facts.firstPaidAtByConversation);
  const convSet = new Set(firstPaidAt.keys());
  let extraPayments = 0;
  let extraRevenue = 0;

  for (const c of checkouts) {
    if (checkoutCoveredByEvents(c.id, eventAsaasIds)) continue;
    const cid = c.conversationId.trim();
    if (!cid) continue;
    const iso = new Date(c.paidAt).toISOString();
    extraPayments += 1;
    extraRevenue += c.amountCents / 100;
    convSet.add(cid);
    const prev = firstPaidAt.get(cid);
    if (!prev || iso < prev) firstPaidAt.set(cid, iso);
  }

  return {
    paidPayments: facts.paidPayments + extraPayments,
    paidConversations: convSet.size,
    revenue: facts.revenue + extraRevenue,
    orphanPaidPayments: facts.orphanPaidPayments,
    firstPaidAtByConversation: firstPaidAt,
  };
}

export function ticketMedioFromFacts(facts: PaidFacts): number {
  if (facts.paidConversations <= 0) return 0;
  return facts.revenue / facts.paidConversations;
}