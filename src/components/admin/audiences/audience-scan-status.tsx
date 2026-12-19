"use client";

import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";
import {
  elapsedLabel,
  formatRecoveryEta,
  formatRecoveryProgressShort,
  parseRecoveryScanProgress,
  type RecoveryScanProgress,
} from "@/lib/recovery/scan-progress";
import { cn } from "@/lib/utils";

export function AudienceScanStatus({
  scanning,
  paused,
  scanProgressRaw,
  compact,
  className,
}: {
  scanning: boolean;
  paused?: boolean;
  scanProgressRaw: unknown;
  compact?: boolean;
  className?: string;
}) {
  const [tick, setTick] = useState(0);
  const progress: RecoveryScanProgress | null = parseRecoveryScanProgress(scanProgressRaw);

  useEffect(() => {
    if (!scanning) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [scanning]);

  if (!scanning && !paused) return null;

  void tick;

  const percent = progress?.percent ?? 6;
  const elapsed = progress?.startedAt ? elapsedLabel(progress.startedAt) : null;
  const headline =
    progress?.label ||
    (paused ? "Busca pausada. Você pode continuar depois." : "Buscando conversas no ManyTalks…");
  const sub =
    progress != null
      ? formatRecoveryProgressShort(progress)
      : "Preparando busca… a página atualiza sozinha.";

  return (
    <div
      className={cn(
        "space-y-2 rounded-lg border border-border bg-[rgb(var(--solid-1))] p-3",
        compact && "p-2.5",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className={cn("font-medium text-foreground", compact ? "text-xs" : "text-sm")}>
          {headline}
        </p>
        <span
          className={cn("text-[var(--grokbott-text-secondary)]", compact ? "text-[10px]" : "text-xs")}
        >
          {progress != null ? formatRecoveryEta(progress) : "em geral 1 a 5 min"}
          {elapsed ? ` · ${elapsed} decorridos` : null}
        </span>
      </div>
      <Progress
        value={percent}
        className={cn(compact && "h-1.5")}
        aria-label="Progresso da busca"
      />
      <p className={cn("text-[var(--grokbott-text-secondary)]", compact ? "text-[11px]" : "text-xs")}>
        {sub}
        {progress && progress.membersFound > 0
          ? ` · ${progress.membersFound} contato${progress.membersFound > 1 ? "s" : ""} encontrado${progress.membersFound > 1 ? "s" : ""}`
          : null}
      </p>
    </div>
  );
}