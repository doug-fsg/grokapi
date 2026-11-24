"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function SidebarNavGroup({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4", className)}>
      <p className="mb-1 px-2 text-[11px] font-medium uppercase tracking-wide text-[rgb(var(--slate-11))]">
        {label}
      </p>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </div>
  );
}

export function SidebarNavItem({
  href,
  label,
  icon: Icon,
  active,
  badge,
  onClick,
}: {
  href?: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  badge?: string | number;
  onClick?: () => void;
}) {
  const className = cn(
    "group flex h-8 w-full items-center gap-2 rounded-lg px-2 text-sm font-normal",
    active
      ? "bg-[rgb(var(--slate-3))] font-medium text-[rgb(var(--slate-12))]"
      : "text-[rgb(var(--slate-11))] hover:bg-[rgb(var(--slate-3)/0.65)] hover:text-[rgb(var(--slate-12))]",
  );
  const inner = (
    <>
      <Icon className="h-4 w-4 shrink-0 opacity-90" strokeWidth={1.75} />
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      {badge !== undefined ? (
        <span className="rounded-md bg-[rgb(var(--slate-4))] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[rgb(var(--slate-11))]">
          {badge}
        </span>
      ) : null}
    </>
  );
  if (onClick) {
    return (
      <li>
        <button type="button" className={className} onClick={onClick}>
          {inner}
        </button>
      </li>
    );
  }
  return (
    <li>
      <Link href={href ?? "#"} className={className} aria-current={active ? "page" : undefined}>
        {inner}
      </Link>
    </li>
  );
}