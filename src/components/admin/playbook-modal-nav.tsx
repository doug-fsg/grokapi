"use client";

import { cn } from "@/lib/utils";

export type PlaybookModalTab = "setup" | "history";

type Props = {
  tab: PlaybookModalTab;
  historyCount: number;
  onChange: (tab: PlaybookModalTab) => void;
};

export function PlaybookModalNav({ tab, historyCount, onChange }: Props) {
  return (
    <nav
      className="flex gap-0 border-b border-[var(--grokbott-hairline)]"
      aria-label="Seções do Playbook"
    >
      <button
        type="button"
        className={cn(
          "border-b-2 px-4 py-2 text-sm font-medium transition-colors",
          tab === "setup"
            ? "border-[var(--grokbott-accent-sunset)] bg-[var(--grokbott-accent-sunset)]/10 text-[var(--grokbott-text-primary)]"
            : "border-transparent text-[var(--grokbott-text-secondary)] hover:bg-[var(--grokbott-surface-2)] hover:text-[var(--grokbott-text-primary)]",
        )}
        aria-current={tab === "setup" ? "page" : undefined}
        onClick={() => onChange("setup")}
      >
        Nova análise
      </button>
      <button
        type="button"
        className={cn(
          "border-b-2 px-4 py-2 text-sm font-medium transition-colors",
          tab === "history"
            ? "border-[var(--grokbott-accent-sunset)] bg-[var(--grokbott-accent-sunset)]/10 text-[var(--grokbott-text-primary)]"
            : "border-transparent text-[var(--grokbott-text-secondary)] hover:bg-[var(--grokbott-surface-2)] hover:text-[var(--grokbott-text-primary)]",
        )}
        aria-current={tab === "history" ? "page" : undefined}
        onClick={() => onChange("history")}
      >
        Histórico{historyCount ? ` (${historyCount})` : ""}
      </button>
    </nav>
  );
}