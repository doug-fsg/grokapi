function parsePayload(raw: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function pickStr(p: Record<string, unknown> | null, ...keys: string[]): string {
  if (!p) return "";
  for (const k of keys) {
    const v = p[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

/** Uma linha legível para tabela / timeline (operador). */
export function logRowSummary(kind: string, payloadRedacted: string): string {
  const p = parsePayload(payloadRedacted);
  const inbound = pickStr(p, "inbound_preview", "content_preview");
  const outbound = pickStr(p, "outbound_preview", "content_preview");
  const err = pickStr(p, "error");

  if (kind === "forward:outbound") {
    const prev = pickStr(p, "content_preview");
    const from = pickStr(p, "from");
    return prev
      ? `Cliente → Grok${from ? ` (${from})` : ""}: «${prev}»`
      : "Mensagem encaminhada ao Grok";
  }
  if (kind === "turn:opened") {
    const prev = pickStr(p, "content_preview");
    return prev ? `Turno aberto — cliente: «${prev}»` : "Turno aberto aguardando resposta";
  }
  if (kind === "turn:resolved") {
    const reason = pickStr(p, "reason") || "resolvido";
    const n = p?.nudges_before_resolve;
    const nudge =
      typeof n === "number" && n > 0 ? ` · ${n} lembrete(s) antes` : "";
    const prev = pickStr(p, "inbound_preview");
    const out = pickStr(p, "outbound_preview");
    if (reason === "send_reply" && out) return `Grok respondeu: «${out}»${nudge}`;
    if (reason === "checkout") return `Resolvido via checkout${nudge}`;
    if (reason === "agent_replied") return `Agente humano respondeu${nudge}`;
    return prev ? `Fechado (${reason}): «${prev}»${nudge}` : `Turno fechado (${reason})${nudge}`;
  }
  if (kind.startsWith("tool:send_reply")) {
    return outbound ? `Enviou ao cliente: «${outbound}»` : "send_reply OK";
  }
  if (kind.startsWith("tool:send_media")) {
    return outbound ? `Enviou mídia: «${outbound}»` : "send_media OK";
  }
  if (kind === "tool:update_lead") {
    const args = p?.args && typeof p.args === "object" ? (p.args as Record<string, unknown>) : p;
    const notes = pickStr(args as Record<string, unknown>, "summary_notes");
    return notes ? `CRM atualizado: ${notes.slice(0, 100)}` : "update_lead OK";
  }
  if (kind === "tool:log_lead_action") {
    const args = p?.args && typeof p.args === "object" ? (p.args as Record<string, unknown>) : p;
    const what = pickStr(args as Record<string, unknown>, "what_done");
    const tipo = pickStr(args as Record<string, unknown>, "tipo");
    return what
      ? `Ação CRM (${tipo || "—"}): ${what.slice(0, 100)}`
      : "log_lead_action OK";
  }
  if (kind.startsWith("tool:")) {
    const name = kind.slice("tool:".length);
    return `Tool ${name}`;
  }
  if (kind.startsWith("tool_error:")) {
    const name = kind.slice("tool_error:".length);
    return err ? `Falha em ${name}: ${err}` : `Falha em ${name}`;
  }
  if (kind === "nudge:reply_overdue") {
    const num = p?.number;
    const max = p?.max;
    const prev = pickStr(p, "content_preview");
    const label =
      typeof num === "number" && typeof max === "number"
        ? `Lembrete ${num}/${max}`
        : "Lembrete reply_overdue";
    return prev ? `${label} — «${prev}»` : label;
  }
  if (kind === "nudge:exhausted") return "Sem resposta após 3 lembretes";
  if (kind.startsWith("nudge:")) return kind.replace("nudge:", "");
  if (kind.includes("error") && err) return err.slice(0, 120);
  if (inbound) return `«${inbound}»`;
  if (outbound) return `«${outbound}»`;
  return "";
}