/** Preview curto para action_logs (texto de mensagem). */
export function contentPreview(text: string, max = 400): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}