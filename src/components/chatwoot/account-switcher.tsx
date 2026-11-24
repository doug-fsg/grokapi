"use client";

import { ChevronsUpDown } from "lucide-react";

/** Bloco superior da sidebar — seletor de account do operador. */
export function ChatwootAccountSwitcher() {
  return (
    <button
      type="button"
      className="flex w-full items-center gap-2 rounded-lg border border-[rgb(var(--border-weak))] bg-[rgb(var(--surface-2))] px-2.5 py-2 text-left shadow-sm transition-colors hover:bg-[rgb(var(--slate-2))]"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--n-brand)] text-xs font-semibold text-white">
        MT
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-[rgb(var(--slate-12))]">
          ManyTalks Bot
        </span>
        <span className="block truncate text-[11px] text-[rgb(var(--slate-11))]">Operador</span>
      </span>
      <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--slate-9))]" />
    </button>
  );
}