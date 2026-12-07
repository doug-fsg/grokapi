import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { paymentEvents } from "@/lib/db/schema";

const BRL = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Último evento de pagamento local por display_id da conversa. */
export async function latestPaymentSummaryByConversation(
  grokbotId: string,
  conversationIds: string[],
): Promise<Map<string, string>> {
  const ids = [...new Set(conversationIds.map((id) => id.trim()).filter(Boolean))];
  const out = new Map<string, string>();
  if (!ids.length) return out;

  const db = getDb();
  const rows = await db
    .select({
      conversationId: paymentEvents.conversationId,
      status: paymentEvents.status,
      amount: paymentEvents.amount,
      createdAt: paymentEvents.createdAt,
    })
    .from(paymentEvents)
    .where(
      and(eq(paymentEvents.grokbotId, grokbotId), inArray(paymentEvents.conversationId, ids)),
    );

  const sorted = [...rows].sort((a, b) =>
    String(a.createdAt) < String(b.createdAt) ? 1 : -1,
  );
  for (const row of sorted) {
    const cid = row.conversationId?.trim();
    if (!cid || out.has(cid)) continue;
    const paid = /RECEIVED|CONFIRMED|PAID/i.test(row.status ?? "");
    const amount = Number(row.amount ?? 0);
    if (paid) {
      out.set(cid, `Pago ${BRL(amount)}`);
    } else {
      out.set(cid, row.status ? `Cobrança · ${row.status}` : "Cobrança gerada");
    }
  }
  return out;
}