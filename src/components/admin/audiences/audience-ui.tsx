"use client";

import { cn } from "@/lib/utils";

export const audienceSelectCls =
  "h-10 w-full rounded-md border border-input bg-[var(--grokbott-surface-1)] px-3 text-sm";

export function AudienceOptionCard({
  selected,
  title,
  hint,
  onClick,
}: {
  selected: boolean;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-xl border p-4 text-left transition-colors",
        selected
          ? "border-[var(--grokbott-accent-sunset)] bg-[var(--grokbott-accent-sunset)]/12 ring-1 ring-[var(--grokbott-accent-sunset)]/40"
          : "border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-1)] hover:bg-[var(--grokbott-surface-2)]",
      )}
    >
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-[var(--grokbott-text-secondary)]">{hint}</p>
    </button>
  );
}

export function AudienceToggleChip({
  on,
  label,
  onToggle,
}: {
  on: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className={cn(
        "rounded-full border px-4 py-2 text-xs font-medium transition-colors",
        on
          ? "border-[var(--grokbott-accent-sunset)] bg-[var(--grokbott-accent-sunset)]/15"
          : "border-[var(--grokbott-hairline)] text-[var(--grokbott-text-secondary)] hover:bg-[var(--grokbott-surface-2)]",
      )}
    >
      {label}
    </button>
  );
}