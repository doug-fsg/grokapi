"use client";

import { formatLogInstant } from "@/lib/datetime/br";
import type { LogRow } from "@/app/(admin)/logs/log-types";

function messageIdFromPayload(raw: string): string | null {
  try {
    const p = JSON.parse(raw) as Record<string, unknown>;
    const id = p.message_id ?? p.inbound_message_id;
    return typeof id === "string" && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

type TurnBlock = {
  key: string;
  startedAt: string;
  messageId: string | null;
  events: LogRow[];
  resolved: boolean;
  open: boolean;
};

function buildTurnBlocks(logs: LogRow[]): TurnBlock[] {
  const asc = [...logs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const blocks: TurnBlock[] = [];
  let current: TurnBlock | null = null;

  for (const log of asc) {
    const opens =
      log.kind === "turn:opened" ||
      (log.kind === "forward:outbound" && !current);
    if (opens) {
      if (current) blocks.push(current);
      current = {
        key: log.id,
        startedAt: log.createdAt,
        messageId: messageIdFromPayload(log.payloadRedacted),
        events: [log],
        resolved: false,
        open: true,
      };
      continue;
    }
    if (current) {
      current.events.push(log);
      if (log.kind === "turn:resolved") {
        current.resolved = true;
        current.open = false;
        blocks.push(current);
        current = null;
      }
      continue;
    }
    blocks.push({
      key: log.id,
      startedAt: log.createdAt,
      messageId: messageIdFromPayload(log.payloadRedacted),
      events: [log],
      resolved: log.kind === "turn:resolved",
      open: false,
    });
  }
  if (current) blocks.push(current);
  return blocks.reverse();
}

function statusLabel(block: TurnBlock) {
  if (block.resolved) return { text: "Respondido", className: "text-[rgb(var(--teal-11))]" };
  if (block.events.some((e) => e.kind === "nudge:exhausted"))
    return { text: "Sem resposta (esgotado)", className: "text-[var(--grokbott-danger)]" };
  const nudges = block.events.filter((e) => e.kind === "nudge:reply_overdue");
  if (nudges.length)
    return {
      text: `Aguardando Grok · lembrete ${nudges.length}/3`,
      className: "text-[rgb(var(--amber-11))]",
    };
  return { text: "Aguardando Grok", className: "text-[rgb(var(--amber-11))]" };
}

export function LogsTimeline({
  logs,
  selectedId,
  onSelect,
}: {
  logs: LogRow[];
  selectedId: string | null;
  onSelect: (row: LogRow) => void;
}) {
  const blocks = buildTurnBlocks(logs);
  if (!blocks.length) {
    return (
      <p className="px-4 py-8 text-center text-sm text-[var(--grokbott-text-secondary)]">
        Nenhum evento nesta conversa. Ajuste filtros ou aguarde novos turnos.
      </p>
    );
  }

  return (
    <div className="max-h-[65vh] space-y-3 overflow-auto p-3">
      {blocks.map((block) => {
        const st = statusLabel(block);
        const started = formatLogInstant(block.startedAt);
        return (
          <div
            key={block.key}
            className="rounded-xl border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-2)]/55 p-3 shadow-sm"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--grokbott-hairline)] pb-2">
              <div>
                <p className="text-xs font-medium text-[var(--grokbott-text-secondary)]">
                  Turno · <span title={started.title}>{started.label}</span>
                </p>
                {block.messageId ? (
                  <p className="font-mono text-xs text-[var(--grokbott-text-secondary)]">
                    msg {block.messageId}
                  </p>
                ) : null}
              </div>
              <span className={`text-xs font-semibold ${st.className}`}>{st.text}</span>
            </div>
            <ol className="relative space-y-2 border-l border-[var(--grokbott-hairline)] pl-4">
              {block.events.map((ev) => {
                const when = formatLogInstant(ev.createdAt);
                const active = selectedId === ev.id;
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      className={`w-full rounded-md px-2 py-1.5 text-left text-sm transition-colors ${
                        active
                          ? "bg-[var(--grokbott-surface-3)]"
                          : "hover:bg-[var(--grokbott-surface-2)]"
                      }`}
                      onClick={() => onSelect(ev)}
                    >
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono text-[10px] text-[var(--grokbott-text-secondary)]" title={when.title}>
                          {when.label}
                        </span>
                        <span className="font-mono text-xs">{ev.kind}</span>
                      </div>
                      {ev.summary ? (
                        <p className="mt-0.5 text-[rgb(var(--slate-12))]">{ev.summary}</p>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
    </div>
  );
}