"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { DashboardMonthNav } from "@/lib/dashboard/resolve-month";

export function DashboardMonthNav({
  slug,
  period,
}: {
  slug: string;
  period: DashboardMonthNav;
}) {
  const base = `/d/${slug}`;
  const q = (mes: string) => `${base}?mes=${mes}`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-[var(--grokbott-surface-2)] px-4 py-3">
      <div>
        <p className="text-xs text-[var(--grokbott-text-tertiary)]">Período</p>
        <p className="font-display text-lg font-semibold capitalize">{period.label}</p>
      </div>
      <div className="flex items-center gap-1">
        {period.prevKey ? (
          <Link
            href={q(period.prevKey)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-[var(--grokbott-text-secondary)] hover:bg-[var(--grokbott-surface-1)]"
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
        ) : (
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent opacity-30">
            <ChevronLeft className="h-4 w-4" />
          </span>
        )}
        {period.nextKey ? (
          <Link
            href={q(period.nextKey)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-[var(--grokbott-text-secondary)] hover:bg-[var(--grokbott-surface-1)]"
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" />
          </Link>
        ) : (
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent opacity-30">
            <ChevronRight className="h-4 w-4" />
          </span>
        )}
      </div>
    </div>
  );
}