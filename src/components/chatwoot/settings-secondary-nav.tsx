"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Server } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/settings", label: "Configurações da conta", icon: Building2, exact: true },
  { href: "/settings/scaling", label: "Como escalar", icon: Server, exact: false, superOnly: true },
];

export function SettingsSecondaryNav({ superAdmin = false }: { superAdmin?: boolean }) {
  const path = usePathname();
  const navItems = items.filter((i) => !i.superOnly || superAdmin);
  return (
    <nav
      className="hidden w-[15rem] shrink-0 flex-col border-r border-[rgb(var(--border-weak))] bg-[rgb(var(--surface-2))] md:flex"
      aria-label="Configurações"
    >
      <div className="border-b border-[rgb(var(--border-weak))] px-5 py-4">
        <h2 className="text-base font-semibold text-[rgb(var(--slate-12))]">Configurações</h2>
      </div>
      <ul className="flex flex-col gap-0.5 p-2">
        {navItems.map((item) => {
          const active = item.exact ? path === item.href : path.startsWith(item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  "flex h-9 items-center gap-2 rounded-lg px-3 text-sm",
                  active
                    ? "bg-[rgb(var(--blue-3))] font-medium text-[rgb(var(--blue-11))]"
                    : "text-[rgb(var(--slate-11))] hover:bg-[rgb(var(--slate-3)/0.5)]",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}