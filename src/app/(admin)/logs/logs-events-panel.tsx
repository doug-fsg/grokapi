"use client";

import Link from "next/link";
import { LogsTimeline } from "@/app/(admin)/logs/logs-timeline";
import { logsKindBadgeClass } from "@/app/(admin)/logs/logs-kind-badge";
import type { LogRow } from "@/app/(admin)/logs/log-types";
import { formatLogInstant } from "@/lib/datetime/br";

export function LogsEventsPanel({
  logs,
  loading,
  view,
  conversationId,
  selected,
  onSelect,
  onPickConversation,
}: {
  logs: LogRow[];
  loading: boolean;
  view: "list" | "timeline";
  conversationId: string;
  selected: LogRow | null;
  onSelect: (row: LogRow) => void;
  onPickConversation: (cid: string) => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
      <div className="logs-panel min-w-0">
        <div className="logs-panel-head flex items-center justify-between px-4 py-2.5">
          <p className="text-xs font-semibold text-[var(--grokbott-text-primary)]">
            {view === "timeline" ? "Timeline por turno" : "Lista de eventos"}
          </p>
          {loading ? (
            <span className="text-[10px] font-medium text-[var(--grokbott-accent-dusk)]">Atualizando…</span>
          ) : (
            <span className="tabular-nums text-[10px] text-[var(--grokbott-text-secondary)]">
              {logs.length} linha(s)
            </span>
          )}
        </div>
        {view === "timeline" && conversationId ? (
          <LogsTimeline logs={logs} selectedId={selected?.id ?? null} onSelect={onSelect} />
        ) : view === "timeline" ? (
          <p className="px-4 py-14 text-center text-sm text-[var(--grokbott-text-secondary)]">
            Informe o ID da conversa para a timeline por turno.
          </p>
        ) : (
          <div className="max-h-[62vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 logs-panel-head text-xs text-[var(--grokbott-text-secondary)]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Quando</th>
                  <th className="px-4 py-2.5 font-semibold">Tipo</th>
                  <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Resumo</th>
                  <th className="px-4 py-2.5 font-semibold">Conv.</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l, i) => {
                  const when = formatLogInstant(l.createdAt);
                  return (
                    <tr
                      key={l.id}
                      data-selected={selected?.id === l.id}
                      className={`logs-table-row cursor-pointer border-t border-[var(--grokbott-hairline)]/80 ${
                        i % 2 === 1 ? "bg-[var(--grokbott-surface-2)]/35" : ""
                      }`}
                      onClick={() => onSelect(l)}
                    >
                      <td
                        className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[var(--grokbott-text-primary)]"
                        title={when.title}
                      >
                        {when.label}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={logsKindBadgeClass(l.kind)} title={l.kind}>
                          {l.kind}
                        </span>
                        <p className="mt-1 line-clamp-2 text-[11px] text-[var(--grokbott-text-secondary)] md:hidden">
                          {l.summary || "—"}
                        </p>
                      </td>
                      <td className="hidden max-w-[300px] px-4 py-2.5 text-[13px] leading-snug text-[var(--grokbott-text-primary)] md:table-cell">
                        {l.summary || (
                          <span className="text-[var(--grokbott-text-secondary)]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        {l.conversationId ? (
                          <button
                            type="button"
                            className="rounded-md px-1.5 py-0.5 font-medium text-[var(--grokbott-accent-sunset-soft)] transition-colors hover:bg-[rgb(var(--blue-3))]/40 hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPickConversation(l.conversationId!);
                            }}
                          >
                            {l.conversationId}
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!logs.length && !loading && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-14 text-center text-sm text-[var(--grokbott-text-secondary)]"
                    >
                      Nenhum evento neste filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <aside className="logs-detail p-4 lg:sticky lg:top-4 lg:self-start">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--grokbott-accent-sunset-soft)]">
          Detalhe
        </h2>
        {!selected ? (
          <p className="mt-3 text-sm leading-relaxed text-[var(--grokbott-text-secondary)]">
            Selecione um evento para ver o payload redigido.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            <span className={logsKindBadgeClass(selected.kind)}>{selected.kind}</span>
            <p className="text-xs text-[var(--grokbott-text-secondary)]">
              {formatLogInstant(selected.createdAt).label}
            </p>
            {selected.botName ? (
              <Link
                href={`/grokbots/${selected.grokbotId}`}
                className="inline-block text-sm font-medium text-[var(--grokbott-accent-sunset-soft)] hover:underline"
              >
                {selected.botName}
              </Link>
            ) : null}
            {selected.summary ? (
              <p className="rounded-lg border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-2)]/60 px-3 py-2 text-sm leading-relaxed">
                {selected.summary}
              </p>
            ) : null}
            <pre className="max-h-[48vh] overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--grokbott-hairline)] bg-[var(--grokbott-canvas)] p-3 font-mono text-[10px] leading-relaxed text-[var(--grokbott-text-primary)]">
              {pretty(selected.payloadRedacted)}
            </pre>
          </div>
        )}
      </aside>
    </div>
  );
}

function pretty(raw: string) {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}