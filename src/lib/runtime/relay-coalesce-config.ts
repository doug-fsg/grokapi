/** Espera após a última mensagem do cliente na mesma conversa antes de 1 POST ao Grok. */
export const RELAY_COALESCE_MS = 10_000;

export function relayCoalesceEnabled() {
  return RELAY_COALESCE_MS > 0;
}

export function nextRelayFlushAt(fromMs = Date.now()) {
  return new Date(fromMs + RELAY_COALESCE_MS).toISOString();
}

/** Junta burst do WhatsApp em um único conteúdo para o envelope. */
export function mergeRelayContents(previous: string, incoming: string) {
  const a = previous.trim();
  const b = incoming.trim();
  if (!a) return b;
  if (!b) return a;
  if (a.includes(b)) return a;
  if (b.includes(a)) return b;
  return `${a}\n${b}`;
}