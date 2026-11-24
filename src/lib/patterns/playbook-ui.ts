import {
  ANALYSIS_KIND_OPTIONS,
  DEPTH_CAPS,
  type PlaybookDepth,
  type PlaybookFilters,
  type PlaybookStatus,
} from "@/lib/patterns/filters";
import { DEPTH_TYPICAL_MINUTES } from "@/lib/patterns/progress";

const DEPTH_LABEL: Record<PlaybookDepth, string> = {
  rapido: "Rápido",
  medio: "Médio",
  profundo: "Profundo",
};

const STATUS_LABEL: Record<PlaybookStatus, string> = {
  resolved: "Resolvidas",
  all: "Todas",
  open: "Abertas",
};

export function playbookDepthHint(depth: PlaybookDepth): string {
  const cap = DEPTH_CAPS[depth].maxConversations;
  const eta = DEPTH_TYPICAL_MINUTES[depth];
  return `~${cap} conversas, ${eta}`;
}

/** Quando há coorte fechou/não, alcance não limita contagem — só leitura por conversa. */
export function playbookDepthReadingHint(depth: PlaybookDepth): string {
  const cap = DEPTH_CAPS[depth];
  const eta = DEPTH_TYPICAL_MINUTES[depth];
  return `até ${cap.maxMsgsPerConv} msgs/conversa, ${eta}`;
}

export function playbookDepthFieldLabel(compareCohorts: boolean): string {
  return compareCohorts ? "Profundidade da leitura" : "Alcance";
}

export function playbookDepthSelectLabel(
  depth: PlaybookDepth,
  compareCohorts = false,
): string {
  const hint = compareCohorts ? playbookDepthReadingHint(depth) : playbookDepthHint(depth);
  return `${DEPTH_LABEL[depth]} (${hint})`;
}

export function playbookScanStatusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Na fila";
    case "running":
      return "Analisando";
    case "ready":
      return "Pronta";
    case "error":
      return "Falhou";
    case "cancelled":
      return "Cancelada";
    default:
      return status;
  }
}

export function playbookFiltersSummary(
  f: PlaybookFilters,
  inboxName?: string | null,
): string {
  const parts: string[] = [
    DEPTH_LABEL[f.depth] ?? f.depth,
    STATUS_LABEL[f.status] ?? f.status,
  ];
  if (f.inboxId != null) {
    parts.push(inboxName?.trim() || `Inbox ${f.inboxId}`);
  }
  if (f.analyses.length) {
    const types = f.analyses.map((a) => {
      const meta = ANALYSIS_KIND_OPTIONS.find((o) => o.kind === a.kind);
      const short = meta?.label ?? a.kind;
      return a.intent === "audit" ? `${short} (auditoria)` : short;
    });
    parts.push(types.join(" + "));
  }
  if (f.compareCohorts) {
    parts.push(`${f.cohortSize}+${f.cohortSize} por lado`);
  }
  return parts.join(", ");
}