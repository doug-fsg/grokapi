import type { ReactNode } from "react";

/** Card padrão do dashboard cliente — neutro, sem faixa colorida. */
export function DashPanel({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border border-border bg-[var(--grokbott-surface-2)] ${className}`}
    >
      {children}
    </div>
  );
}