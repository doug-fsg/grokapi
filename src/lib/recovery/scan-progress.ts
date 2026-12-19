export type RecoveryScanPhase =
  | "queued"
  | "listing"
  | "analyzing"
  | "saving"
  | "paused"
  | "done";

export type RecoveryScanProgress = {
  phase: RecoveryScanPhase;
  label: string;
  percent: number;
  conversationsTarget: number;
  conversationsListed: number;
  conversationsAnalyzed: number;
  conversationsAnalyzeTotal: number;
  membersFound: number;
  etaSeconds: number | null;
  startedAt: string;
  typicalMinutes: string;
  scanMode?: "fresh" | "append";
};

const PHASE_WEIGHT = {
  listing: 22,
  analyzing: 73,
  saving: 5,
} as const;

export function typicalMinutesForRecovery(useHeuristic: boolean, maxConversations: number): string {
  if (useHeuristic) {
    if (maxConversations <= 50) return "2 a 6 min";
    if (maxConversations <= 150) return "4 a 12 min";
    return "6 a 20 min (pode ir além em base grande)";
  }
  if (maxConversations <= 100) return "30s a 2 min";
  return "1 a 3 min";
}

export function computeRecoveryPercent(input: {
  phase: RecoveryScanPhase;
  conversationsListed: number;
  conversationsAnalyzed: number;
  conversationsAnalyzeTotal: number;
}): number {
  if (input.phase === "queued") return 2;
  if (input.phase === "listing") return 8;
  if (input.phase === "saving") return 96;
  if (input.phase === "done") return 100;
  if (input.phase === "paused") {
    const total = Math.max(1, input.conversationsAnalyzeTotal);
    const analyzed = Math.min(total, input.conversationsAnalyzed);
    return Math.round(PHASE_WEIGHT.listing + (analyzed / total) * PHASE_WEIGHT.analyzing);
  }
  const total = Math.max(1, input.conversationsAnalyzeTotal);
  const analyzed = Math.min(total, input.conversationsAnalyzed);
  const frac = analyzed / total;
  return Math.round(PHASE_WEIGHT.listing + frac * PHASE_WEIGHT.analyzing);
}

export function estimateRecoveryEtaSeconds(
  startedAt: string,
  percent: number,
  phase: RecoveryScanPhase,
): number | null {
  if (phase === "queued" || phase === "listing") return null;
  if (percent < 10) return null;
  const started = Date.parse(startedAt);
  if (!Number.isFinite(started)) return null;
  const elapsed = (Date.now() - started) / 1000;
  if (elapsed < 4) return null;
  const remaining = (elapsed * (100 - percent)) / percent;
  if (!Number.isFinite(remaining) || remaining < 0) return null;
  return Math.round(Math.min(remaining, 60 * 180));
}

export function formatRecoveryEta(progress: RecoveryScanProgress): string {
  if (progress.etaSeconds == null) return `em geral ${progress.typicalMinutes}`;
  if (progress.etaSeconds < 50) return `~${progress.etaSeconds}s restantes`;
  const mins = Math.max(1, Math.round(progress.etaSeconds / 60));
  return `~${mins} min restante${mins > 1 ? "s" : ""}`;
}

export function formatRecoveryProgressShort(progress: RecoveryScanProgress): string {
  if (progress.phase === "queued") return "Na fila do worker…";
  if (progress.phase === "paused") return `${progress.percent}% · busca pausada`;
  if (progress.phase === "listing") return `${progress.percent}% · listando conversas`;
  if (progress.phase === "analyzing") {
    const a = progress.conversationsAnalyzed;
    const t = progress.conversationsAnalyzeTotal || "—";
    return `${progress.percent}% · analisando ${a}/${t}`;
  }
  if (progress.phase === "saving") return `${progress.percent}% · montando lista`;
  return "Pronto";
}

export function parseRecoveryScanProgress(raw: unknown): RecoveryScanProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const phase = String(o.phase ?? "");
  if (!["queued", "listing", "analyzing", "saving", "paused", "done"].includes(phase)) return null;
  return {
    phase: phase as RecoveryScanPhase,
    label: String(o.label ?? ""),
    percent: Math.max(0, Math.min(100, Number(o.percent) || 0)),
    conversationsTarget: Number(o.conversationsTarget) || 0,
    conversationsListed: Number(o.conversationsListed) || 0,
    conversationsAnalyzed: Number(o.conversationsAnalyzed) || 0,
    conversationsAnalyzeTotal: Number(o.conversationsAnalyzeTotal) || 0,
    membersFound: Number(o.membersFound) || 0,
    etaSeconds:
      o.etaSeconds == null || o.etaSeconds === "" ? null : Number(o.etaSeconds),
    startedAt: String(o.startedAt ?? ""),
    typicalMinutes: String(o.typicalMinutes ?? "1 a 3 min"),
    scanMode: o.scanMode === "append" ? "append" : o.scanMode === "fresh" ? "fresh" : undefined,
  };
}

export function elapsedLabel(startedAt: string): string | null {
  const started = Date.parse(startedAt);
  if (!Number.isFinite(started)) return null;
  const sec = Math.max(0, Math.floor((Date.now() - started) / 1000));
  if (sec < 5) return null;
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}