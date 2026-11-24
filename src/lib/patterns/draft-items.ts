import type { DurationBand } from "@/lib/patterns/stats";

export type PatternWeightedItem = {
  text: string;
  count: number;
  agents?: string[];
  bands?: DurationBand[];
};

export type PlaybookFactsCompact = {
  agent: string;
  band: DurationBand | null;
  activityAt: number | null;
  cohort: string;
};

export type PlaybookResultViewFilter = {
  agent: string | null;
  periodDays: number | null;
};

const MS_DAY = 86_400_000;

export function parseWeightedItems(raw: unknown, max = 24): PatternWeightedItem[] {
  if (!Array.isArray(raw)) return [];
  const out: PatternWeightedItem[] = [];
  for (const entry of raw) {
    if (typeof entry === "string") {
      const text = entry.trim();
      if (text) out.push({ text, count: 1 });
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const o = entry as Record<string, unknown>;
    const text = String(o.text ?? o.label ?? "").trim();
    if (!text) continue;
    const count = Math.max(1, Math.min(999, Math.floor(Number(o.count) || 1)));
    const agents = Array.isArray(o.agents)
      ? o.agents.map((a) => String(a).trim()).filter(Boolean).slice(0, 8)
      : undefined;
    const bands = Array.isArray(o.bands)
      ? (o.bands.map((b) => String(b).trim()).filter(Boolean) as DurationBand[])
      : undefined;
    out.push({ text, count, agents, bands });
    if (out.length >= max) break;
  }
  return out;
}

export function weightedItemsToStrings(items: PatternWeightedItem[]): string[] {
  return items.map((i) => i.text);
}

export function pctOfSignalTotal(count: number, items: PatternWeightedItem[]): number | null {
  const total = items.reduce((s, i) => s + Math.max(1, i.count), 0);
  if (!total) return null;
  return Math.round((count / total) * 100);
}

export function filterFactsCompact(
  facts: PlaybookFactsCompact[],
  filter: PlaybookResultViewFilter,
): PlaybookFactsCompact[] {
  const now = Date.now();
  return facts.filter((f) => {
    if (filter.agent && f.agent !== filter.agent) return false;
    if (filter.periodDays != null && f.activityAt != null) {
      if (f.activityAt < now - filter.periodDays * MS_DAY) return false;
    } else if (filter.periodDays != null && f.activityAt == null) {
      return false;
    }
    return true;
  });
}

function agentMatches(itemAgent: string, selected: string): boolean {
  return itemAgent.toLowerCase() === selected.toLowerCase();
}

export function filterWeightedItems(
  items: PatternWeightedItem[],
  filter: PlaybookResultViewFilter,
): PatternWeightedItem[] {
  if (!filter.agent && filter.periodDays == null) return items;
  return items.filter((item) => {
    if (filter.agent && item.agents?.length) {
      if (!item.agents.some((a) => agentMatches(a, filter.agent!))) return false;
    }
    return true;
  });
}

export function uniqueAgentsFromFacts(facts: PlaybookFactsCompact[]): string[] {
  const set = new Set<string>();
  for (const f of facts) {
    if (f.agent && f.agent !== "sem-atendente") set.add(f.agent);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "pt-BR"));
}