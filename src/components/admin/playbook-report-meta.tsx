"use client";

import type { PlaybookFilters } from "@/lib/patterns/filters";
import {
  ANALYSIS_KIND_OPTIONS,
  DEPTH_CAPS,
  type PlaybookDepth,
  type PlaybookStatus,
} from "@/lib/patterns/filters";

type Chip = { label: string; value: string };

const DEPTH: Record<PlaybookDepth, string> = {
  rapido: "Rápido",
  medio: "Médio",
  profundo: "Profundo",
};

const STATUS: Record<PlaybookStatus, string> = {
  resolved: "Resolvidas",
  all: "Todas",
  open: "Abertas",
};

export function buildReportMetaChips(input: {
  filters?: PlaybookFilters | null;
  inboxName?: string | null;
  domain?: string | null;
  modelUsed?: string | null;
  sampled?: {
    conversations: number;
    messages: number;
    win?: number;
    lose?: number;
  } | null;
  sentAt?: string | null;
  fallbackSummary?: string | null;
}): Chip[] {
  const chips: Chip[] = [];
  const f = input.filters;

  if (f) {
    chips.push({ label: "Leitura", value: DEPTH[f.depth] ?? f.depth });
    chips.push({ label: "Status", value: STATUS[f.status] ?? f.status });
    if (f.inboxId != null) {
      chips.push({
        label: "Inbox",
        value: input.inboxName?.trim() || `ID ${f.inboxId}`,
      });
    }
    for (const a of f.analyses) {
      const meta = ANALYSIS_KIND_OPTIONS.find((o) => o.kind === a.kind);
      const name = meta?.label ?? a.kind;
      chips.push({
        label: "Foco",
        value: a.intent === "audit" ? `${name}, auditoria` : name,
      });
    }
    if (f.compareCohorts) {
      chips.push({ label: "Amostra", value: `${f.cohortSize}+${f.cohortSize}` });
    } else if (f.maxConversations != null) {
      chips.push({ label: "Amostra", value: String(f.maxConversations) });
    } else {
      chips.push({
        label: "Amostra",
        value: `até ${DEPTH_CAPS[f.depth].maxConversations}`,
      });
    }
  } else if (input.fallbackSummary) {
    chips.push({ label: "Filtros", value: input.fallbackSummary });
  }

  if (input.domain && input.domain !== "indefinido") {
    chips.push({ label: "Domínio", value: input.domain });
  }
  if (input.modelUsed) {
    chips.push({ label: "Modelo", value: input.modelUsed });
  }
  if (input.sampled) {
    chips.push({
      label: "Conversas",
      value: String(input.sampled.conversations),
    });
    chips.push({ label: "Mensagens", value: String(input.sampled.messages) });
    if (input.sampled.win != null || input.sampled.lose != null) {
      chips.push({
        label: "Coorte",
        value: `fechou ${input.sampled.win ?? 0}, não ${input.sampled.lose ?? 0}`,
      });
    }
  }
  if (input.sentAt) {
    chips.push({ label: "Bot", value: "enviado" });
  }

  return chips;
}

export function PlaybookReportMeta({ chips }: { chips: Chip[] }) {
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5" role="list" aria-label="Resumo da análise">
      {chips.map((c) => (
        <span
          key={`${c.label}:${c.value}`}
          role="listitem"
          className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-2)] px-2.5 py-0.5 text-xs"
        >
          <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-[var(--grokbott-text-tertiary)]">
            {c.label}
          </span>
          <span className="truncate text-[var(--grokbott-text-secondary)]">{c.value}</span>
        </span>
      ))}
    </div>
  );
}