import { cn } from "@/lib/utils";

export function ChatwootListPanel({
  children,
  className,
  title,
  action,
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-[rgb(var(--border-weak))] bg-[rgb(var(--card-color))] shadow-sm",
        className,
      )}
    >
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b border-[rgb(var(--border-weak))] px-4 py-3">
          <h3 className="text-sm font-semibold text-[rgb(var(--slate-12))]">{title}</h3>
          {action}
        </div>
      ) : null}
      <ul className="divide-y divide-[rgb(var(--border-weak))]">{children}</ul>
    </div>
  );
}

export function ChatwootListRow({
  children,
  className,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const base = cn(
    "flex flex-wrap items-center gap-3 px-4 py-3 text-sm transition-colors",
    onClick && "cursor-pointer hover:bg-[rgb(var(--slate-2))]",
    className,
  );
  if (onClick) {
    return (
      <li>
        <button type="button" className={cn(base, "w-full text-left")} onClick={onClick}>
          {children}
        </button>
      </li>
    );
  }
  return <li className={base}>{children}</li>;
}