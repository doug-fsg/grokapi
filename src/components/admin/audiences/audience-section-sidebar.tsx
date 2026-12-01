"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { slug: "filtros", label: "Montar busca", hint: "Quem entra na lista" },
  { slug: "contatos", label: "Contatos", hint: "Revise antes de ligar" },
  { slug: "ativar", label: "Ligar ao Grok", hint: "Ativação e alcance" },
] as const;

type Props = {
  base: string;
  pathname: string;
  listReady: boolean;
  scanning: boolean;
};

export function AudienceSectionSidebar({ base, pathname, listReady, scanning }: Props) {
  return (
    <aside
      className="sticky top-14 z-10 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 flex-col border-r border-border bg-[var(--grokbott-surface-1)] md:flex"
      aria-label="Etapas do público"
    >
      <div className="border-b border-border px-4 py-4">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--grokbott-text-secondary)]">
          Este público
        </p>
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
        {SECTIONS.map(({ slug, label, hint }) => {
          const href = `${base}/${slug}`;
          const current = pathname.endsWith(`/${slug}`);
          const locked =
            (slug === "contatos" && !listReady && !scanning) ||
            (slug === "ativar" && !listReady);
          if (locked) {
            return (
              <span
                key={slug}
                className="cursor-not-allowed rounded-md px-3 py-2.5 opacity-45"
                title="Busque contatos em Montar busca"
              >
                <span className="block text-sm text-[var(--grokbott-text-secondary)]">{label}</span>
                <span className="mt-0.5 block text-xs text-[var(--grokbott-text-secondary)]">
                  {hint}
                </span>
              </span>
            );
          }
          return (
            <Link
              key={slug}
              href={href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-2.5 transition-colors",
                current
                  ? "bg-[rgb(var(--solid-2))] font-medium text-[var(--grokbott-text-primary)] shadow-[inset_3px_0_0_rgb(var(--teal-9))]"
                  : "text-[var(--grokbott-text-secondary)] hover:bg-[rgb(var(--slate-3)/0.45)] hover:text-[var(--grokbott-text-primary)]",
              )}
            >
              <span className="block text-sm">{label}</span>
              <span className="mt-0.5 block text-xs opacity-80">{hint}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}