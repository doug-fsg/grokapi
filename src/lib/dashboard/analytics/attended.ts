import { jsonParse } from "@/lib/utils";

export type HandledEvent = {
  type: string;
  payloadJson: string;
  createdAt: string;
};

/**
 * Conversa atendida = pelo menos um `message_handled` com conversationId.
 * firstHandledAt = instante da primeira resposta da IA na conversa.
 */
export function indexAttendedConversations(events: HandledEvent[]): Map<string, string> {
  const first = new Map<string, string>();
  for (const e of events) {
    if (e.type !== "message_handled") continue;
    const payload = jsonParse<{ conversationId?: string }>(e.payloadJson, {});
    const id = String(payload.conversationId ?? "").trim();
    if (!id) continue;
    const prev = first.get(id);
    if (!prev || e.createdAt < prev) first.set(id, e.createdAt);
  }
  return first;
}

export function conversationsWithCharge(
  conversationIds: Iterable<string>,
  chargeConvIds: Set<string>,
): number {
  let n = 0;
  for (const id of conversationIds) {
    if (chargeConvIds.has(id)) n += 1;
  }
  return n;
}