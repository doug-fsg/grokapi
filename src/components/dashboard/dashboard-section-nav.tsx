"use client";

const LINKS = [
  { href: "#resumo", label: "Resumo" },
  { href: "#funil", label: "Funil" },
  { href: "#graficos", label: "Gráficos" },
  { href: "#contatos", label: "Contatos" },
] as const;

export function DashboardSectionNav() {
  return (
    <nav
      className="sticky top-0 z-20 -mx-4 border-b border-border bg-[color-mix(in_srgb,var(--grokbott-canvas)_92%,transparent)] px-4 py-2 backdrop-blur-sm sm:-mx-6 sm:px-6"
      aria-label="Seções do painel"
    >
      <ul className="flex gap-1 overflow-x-auto text-sm">
        {LINKS.map((link) => (
          <li key={link.href}>
            <a
              href={link.href}
              className="inline-block whitespace-nowrap rounded-lg px-3 py-1.5 text-[var(--grokbott-text-secondary)] hover:bg-[var(--grokbott-surface-2)] hover:text-[var(--grokbott-text-primary)]"
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}