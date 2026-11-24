"use client";

import { useRouter } from "next/navigation";
import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { SidebarNavItem } from "@/components/chatwoot/nav";

export function ChatwootSidebarFooter({ settingsActive }: { settingsActive?: boolean }) {
  const router = useRouter();
  return (
    <div className="mt-auto space-y-2 border-t border-[rgb(var(--border-weak))] p-2">
      <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[rgb(var(--blue-3))] text-xs font-semibold text-[rgb(var(--blue-11))]">
            OP
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[rgb(var(--slate-12))]">Operador</p>
            <p className="truncate text-[11px] text-[rgb(var(--slate-11))]">administrador</p>
          </div>
        </div>
        <ThemeToggle />
      </div>
      <ul className="flex flex-col gap-0.5">
        <SidebarNavItem
          href="/settings"
          label="Configurações"
          icon={Settings}
          active={settingsActive}
        />
        <SidebarNavItem
          label="Sair"
          icon={LogOut}
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            router.push("/login");
          }}
        />
      </ul>
    </div>
  );
}