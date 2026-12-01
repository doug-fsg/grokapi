import type { PlaybookStatus } from "@/lib/patterns/filters";
import { COHORT_SIZE_MAX } from "@/lib/patterns/filters";

export type RecoveryCrmMatch = "any" | "all";
export type RecoveryMergePolicy = "replace" | "merge";

export type RecoveryFilters = {
  status: PlaybookStatus;
  inboxId: number | null;
  maxConversations: number;
  listLabels: string[];
  loseLabels: string[];
  loseStages: string[];
  winLabels: string[];
  winStages: string[];
  useHeuristic: boolean;
  crmMatch: RecoveryCrmMatch;
  whatsappOnly: boolean;
};

export type RecoveryPreviewMember = {
  conversation_id: string;
  contact_id: number | null;
  contact_name: string;
  conv_status: string;
  inbox_id: number | null;
  stage: string | null;
  labels: string[];
  lost_opportunity: boolean;
  outcome: string;
  how: string;
  loss_summary?: string;
  approach_hint?: string;
  last_client_snippet?: string | null;
  had_proposal?: boolean;
  conversation_url?: string;
};

export function defaultRecoveryFilters(): RecoveryFilters {
  return {
    status: "resolved",
    inboxId: null,
    maxConversations: 50,
    listLabels: [],
    loseLabels: [],
    loseStages: [],
    winLabels: [],
    winStages: [],
    useHeuristic: true,
    crmMatch: "any",
    whatsappOnly: false,
  };
}

function parseLabelList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean).slice(0, 8);
  }
  if (typeof raw === "string") {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
  }
  return [];
}

export function normalizeRecoveryFilters(raw: unknown): RecoveryFilters {
  const d = defaultRecoveryFilters();
  if (!raw || typeof raw !== "object") return d;
  const o = raw as Record<string, unknown>;
  const status = String(o.status ?? d.status) as PlaybookStatus;
  return {
    status: (["resolved", "all", "open"] as const).includes(status as PlaybookStatus)
      ? status
      : d.status,
    inboxId:
      o.inboxId === null || o.inboxId === undefined || o.inboxId === ""
        ? null
        : Number(o.inboxId) || null,
    maxConversations: Math.max(
      1,
      Math.min(COHORT_SIZE_MAX, Math.floor(Number(o.maxConversations) || d.maxConversations)),
    ),
    listLabels: parseLabelList(o.listLabels),
    loseLabels: parseLabelList(o.loseLabels),
    loseStages: parseLabelList(o.loseStages),
    winLabels: parseLabelList(o.winLabels),
    winStages: parseLabelList(o.winStages),
    useHeuristic: o.useHeuristic === undefined ? d.useHeuristic : Boolean(o.useHeuristic),
    crmMatch: o.crmMatch === "all" ? "all" : "any",
    whatsappOnly: Boolean(o.whatsappOnly),
  };
}

export function assertRecoveryFilters(f: RecoveryFilters): string | null {
  const hasCrm = f.loseLabels.length > 0 || f.loseStages.length > 0;
  if (!hasCrm && !f.useHeuristic) {
    return "Marque heurística de oportunidade perdida ou escolha etiquetas/estágios de perda.";
  }
  return null;
}

export function recoveryFiltersLabel(f: RecoveryFilters): string {
  const parts = [f.status, `max:${f.maxConversations}`];
  if (f.inboxId != null) parts.push(`inbox:${f.inboxId}`);
  if (f.loseLabels.length) parts.push(`loseL:${f.loseLabels.join("+")}`);
  if (f.loseStages.length) parts.push(`loseS:${f.loseStages.join("+")}`);
  if (f.useHeuristic) parts.push("heur");
  if (f.whatsappOnly) parts.push("wa");
  return parts.join("|");
}