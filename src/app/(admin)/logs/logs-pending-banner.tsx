"use client";

import { formatLogInstant } from "@/lib/datetime/br";
import type { PendingTurn } from "@/app/(admin)/logs/log-types";

export function LogsPendingBanner({
  pending,
  onPickConversation,
}: {
  pending: PendingTurn[];
  onPickConversation: (conversationId: string) => void;
}) {
  if (!pending.length) return null;

  return (
    <div className="rounded-lg border border-[rgb(var(--amber-6))] bg-[rgb(var(--amber-2))]/40 p-3 dark:bg-[rgb(var(--amber-3))]/10">
      <p className="text-sm font-semibold text-[rgb(var(--slate-12))]">
        {pending.length} conversa(s) aguardando resposta do Grok
      </p>
      <ul className="mt-2 space-y-2">
        {pending.slice(0, 8).map((p) => {
          const fwd = formatLogInstant(p.forwardedAt);
          return (
            <li
              key={p.id}
              className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-1)] px-3 py-2 text-sm"
            >
              <PendingRowBody p={p} fwdTitle={fwd.title} fwdLabel={fwd.label} />
              <button
                type="button"
                className="shrink-0 text-xs font-medium text-[rgb(var(--blue-11))] hover:underline"
                onClick={() => onPickConversation(p.conversationId)}
              >
                Ver timeline
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PendingRowBody({
  p,
  fwdTitle,
  fwdLabel,
}: {
  p: PendingTurn;
  fwdTitle: string;
  fwdLabel: string;
}) {
  return (
    <div className="min-w-0 flex-1">
      <p className="font-mono text-xs text-[var(--grokbott-text-secondary)]">
        #{p.conversationId}
        {p.contactName ? ` · ${p.contactName}` : ""}
      </p>
      {p.contentPreview ? (
        <p className="mt-0.5 line-clamp-2 text-[rgb(var(--slate-12))]">«{p.contentPreview}»</p>
      ) : null}
      <p className="mt-1 text-xs text-[var(--grokbott-text-secondary)]">
        Encaminhado <span title={fwdTitle}>{fwdLabel}</span>
        {" · "}
        {p.nudgeCount}/{p.nudge_max} lembretes
        {p.nextNudgeAt ? ` · próximo ${formatLogInstant(p.nextNudgeAt).label}` : ""}
      </p>
    </div>
  );
}