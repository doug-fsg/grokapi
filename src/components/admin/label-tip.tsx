"use client";

import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

export function LabelTip({
  label,
  htmlFor,
  tip,
  children,
}: {
  label: string;
  htmlFor?: string;
  tip?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <Label htmlFor={htmlFor}>{label}</Label>
        {tip ? (
          <button
            type="button"
            tabIndex={-1}
            title={tip}
            aria-label={tip}
            className="inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-2)] text-[10px] font-medium leading-none text-[var(--grokbott-text-secondary)]"
          >
            ?
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}