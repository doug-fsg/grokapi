"use client";

import { Button } from "@/components/ui/button";
import type { PlaybookResultViewFilter } from "@/lib/patterns/draft-items";

const selectCls =
  "h-8 min-w-0 flex-1 rounded-md border border-input bg-[var(--grokbott-surface-1)] px-2 text-xs sm:max-w-[9rem]";

type Props = {
  agents: string[];
  filter: PlaybookResultViewFilter;
  busy?: boolean;
  pdfBusy?: boolean;
  sentAt?: string | null;
  sendTip?: string;
  onFilterChange: (next: PlaybookResultViewFilter) => void;
  onRequestSend: () => void;
  onDownloadPdf: () => void;
  showFilters: boolean;
};

export function PlaybookResultToolbar({
  agents,
  filter,
  busy,
  pdfBusy,
  sentAt,
  sendTip,
  onFilterChange,
  onRequestSend,
  onDownloadPdf,
  showFilters,
}: Props) {
  const sendLabel = busy ? "Enviando…" : sentAt ? "Reenviar" : "Enviar ao bot";

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-2)] px-2 py-1.5">
      {showFilters ? (
        <>
          <label className="sr-only" htmlFor="pb-filter-period">
            Período
          </label>
          <select
            id="pb-filter-period"
            className={selectCls}
            title="Período da última atividade"
            value={filter.periodDays ?? ""}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                periodDays: e.target.value ? Number(e.target.value) : null,
              })
            }
          >
            <option value="">Período: tudo</option>
            <option value="7">7 dias</option>
            <option value="30">30 dias</option>
            <option value="90">90 dias</option>
            <option value="180">6 meses</option>
          </select>
          <label className="sr-only" htmlFor="pb-filter-agent">
            Atendente
          </label>
          <select
            id="pb-filter-agent"
            className={selectCls}
            title="Filtrar por atendente"
            value={filter.agent ?? ""}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                agent: e.target.value || null,
              })
            }
          >
            <option value="">Atendente: todos</option>
            {agents.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </>
      ) : null}
      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8"
          disabled={pdfBusy}
          title="Baixar relatório em PDF"
          onClick={() => void onDownloadPdf()}
        >
          {pdfBusy ? "Gerando…" : "Baixar PDF"}
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-8"
          disabled={busy}
          title={sendTip}
          onClick={onRequestSend}
        >
          {sendLabel}
        </Button>
      </div>
    </div>
  );
}