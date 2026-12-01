import { pickKanbanStage } from "@/lib/patterns/listing";

export function conversationLabels(conv: Record<string, unknown>): string[] {
  const raw = conv.labels ?? (conv.meta as { labels?: unknown } | undefined)?.labels;
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => String(x).trim()).filter(Boolean);
}

export function pickContactId(conv: Record<string, unknown>): number | null {
  const meta = (conv.meta ?? {}) as Record<string, unknown>;
  const sender = meta.sender as { id?: unknown } | undefined;
  const direct = conv.contact_id ?? sender?.id;
  const n = Number(direct);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function pickInboxId(conv: Record<string, unknown>): number | null {
  const raw =
    conv.inbox_id ?? (conv.meta as { inbox?: { id?: number } } | undefined)?.inbox?.id;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function convStatusOf(conv: Record<string, unknown>): string {
  return String(conv.status ?? "open").toLowerCase();
}

export function matchesWin(
  conv: Record<string, unknown>,
  winLabels: string[],
  winStages: string[],
): boolean {
  const labels = new Set(conversationLabels(conv).map((l) => l.toLowerCase()));
  for (const w of winLabels) {
    if (labels.has(w.toLowerCase())) return true;
  }
  const stage = (pickKanbanStage(conv) ?? "").toLowerCase();
  for (const w of winStages) {
    if (stage && stage === w.toLowerCase()) return true;
  }
  return false;
}

export function matchesLoseCrm(
  conv: Record<string, unknown>,
  loseLabels: string[],
  loseStages: string[],
  crmMatch: "any" | "all",
): boolean {
  const hasLabelRule = loseLabels.length > 0;
  const hasStageRule = loseStages.length > 0;
  if (!hasLabelRule && !hasStageRule) return true;

  const labels = new Set(conversationLabels(conv).map((l) => l.toLowerCase()));
  const labelOk = !hasLabelRule || loseLabels.some((l) => labels.has(l.toLowerCase()));
  const stage = (pickKanbanStage(conv) ?? "").toLowerCase();
  const stageOk =
    !hasStageRule || loseStages.some((s) => stage && stage === s.toLowerCase());

  if (hasLabelRule && hasStageRule) {
    return crmMatch === "all" ? labelOk && stageOk : labelOk || stageOk;
  }
  return hasLabelRule ? labelOk : stageOk;
}