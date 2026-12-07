"use client";

import { useMemo, useState } from "react";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import {
  buildReportMetaChips,
  PlaybookReportMeta,
} from "@/components/admin/playbook-report-meta";
import { PlaybookResultToolbar } from "@/components/admin/playbook-result-toolbar";
import { Button } from "@/components/ui/button";
import type { PlaybookFilters } from "@/lib/patterns/filters";
import { downloadPlaybookReportPdf } from "@/lib/patterns/report-export";
import type { PatternDraft } from "@/lib/patterns/analyze";
import {
  filterWeightedItems,
  pctOfSignalTotal,
  uniqueAgentsFromFacts,
  type PatternWeightedItem,
  type PlaybookFactsCompact,
  type PlaybookResultViewFilter,
} from "@/lib/patterns/draft-items";

export type PatternDraftView = {
  tone: string;
  domain?: string;
  objections: string[];
  openings: string[];
  closes: string[];
  do: string[];
  dont: string[];
  excerpts: string[];
  purchaseSignals?: string[];
  purchaseSignalsWeighted?: PatternWeightedItem[];
  objectionsWeighted?: PatternWeightedItem[];
  agentLines?: string[];
  silencePatterns?: string[];
  mentalTriggers?: string[];
  mentalTriggersWeighted?: PatternWeightedItem[];
  lengthVsConversion?: string;
  timeToSignal?: string;
  products?: string[];
  agentRanking?: string[];
  proposals?: string[];
  proposalsWeighted?: PatternWeightedItem[];
  lostOpportunities?: string[];
  lostOpportunitiesWeighted?: PatternWeightedItem[];
  languageStyle?: string[];
  languageStyleWeighted?: PatternWeightedItem[];
  languageIssues?: string[];
  languageIssuesWeighted?: PatternWeightedItem[];
  closeBehavior?: string[];
  closeBehaviorWeighted?: PatternWeightedItem[];
  sellerFaults?: string[];
  sellerFaultsWeighted?: PatternWeightedItem[];
};

type Sampled = {
  conversations: number;
  messages: number;
  win?: number;
  lose?: number;
  factsCompact?: PlaybookFactsCompact[];
};

type Props = {
  draft: PatternDraftView;
  botName: string;
  scanId?: string;
  createdAt?: string;
  filters?: PlaybookFilters | null;
  inboxName?: string | null;
  filtersLabel?: string | null;
  modelUsed?: string | null;
  sampled?: Sampled | null;
  sentAt?: string | null;
  busy?: boolean;
  dense?: boolean;
  onSend: () => void | Promise<void>;
};

const DEFAULT_VIEW_FILTER: PlaybookResultViewFilter = {
  agent: null,
  periodDays: null,
};

function resolveWeighted(
  weighted: PatternWeightedItem[] | undefined,
  plain: string[] | undefined,
): PatternWeightedItem[] {
  if (weighted?.length) return weighted;
  return (plain ?? []).map((text) => ({ text, count: 1 }));
}

export function PatternScanResults({
  draft,
  botName,
  scanId,
  createdAt,
  filters,
  inboxName,
  filtersLabel,
  modelUsed,
  sampled,
  sentAt,
  busy,
  dense,
  onSend,
}: Props) {
  const [showMore, setShowMore] = useState(false);
  const [viewFilter, setViewFilter] = useState<PlaybookResultViewFilter>(DEFAULT_VIEW_FILTER);
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const facts = useMemo(() => sampled?.factsCompact ?? [], [sampled?.factsCompact]);
  const agents = useMemo(() => uniqueAgentsFromFacts(facts), [facts]);

  const applyViewFilter = (items: PatternWeightedItem[]) =>
    filterWeightedItems(items, viewFilter);

  const domain =
    draft.domain && draft.domain !== "indefinido" ? draft.domain : null;

  const metaChips = buildReportMetaChips({
    filters: filters ?? undefined,
    inboxName,
    domain,
    modelUsed,
    sampled,
    sentAt,
    fallbackSummary: filtersLabel,
  });

  const sendTip =
    "Publica o rascunho no runtime (evento playbook_patterns). Configure o webhook em Runtime.";

  function exportPayload(): Parameters<typeof downloadPlaybookReportPdf>[0] {
    const meta: Record<string, string> = {};
    for (const c of metaChips) meta[c.label] = c.value;
    return {
      botName,
      scanId,
      createdAt,
      draft: draft as PatternDraft,
      meta,
    };
  }

  const purchaseSignals = applyViewFilter(
    resolveWeighted(draft.purchaseSignalsWeighted, draft.purchaseSignals),
  );
  const objections = applyViewFilter(
    resolveWeighted(draft.objectionsWeighted, draft.objections),
  );
  const mentalTriggers = applyViewFilter(
    resolveWeighted(draft.mentalTriggersWeighted, draft.mentalTriggers),
  );

  const detailBlocks: {
    title: string;
    type: "weighted" | "text" | "plain";
    weighted?: PatternWeightedItem[];
    items?: string[];
    text?: string;
    accent?: "warn";
  }[] = [
    { title: "Gatilhos mentais", type: "weighted", weighted: mentalTriggers },
    { title: "Linha por atendente", type: "plain", items: draft.agentLines },
    { title: "Silêncio do cliente", type: "plain", items: draft.silencePatterns },
    { title: "Duração e fechamento", type: "text", text: draft.lengthVsConversion },
    { title: "Tempo até sinal (faixas)", type: "text", text: draft.timeToSignal },
    { title: "Produtos / facilidade", type: "plain", items: draft.products },
    { title: "Ranking atendente", type: "plain", items: draft.agentRanking },
    {
      title: "Propostas",
      type: "weighted",
      weighted: applyViewFilter(
        resolveWeighted(draft.proposalsWeighted, draft.proposals),
      ),
    },
    {
      title: "Oportunidades perdidas",
      type: "weighted",
      weighted: applyViewFilter(
        resolveWeighted(draft.lostOpportunitiesWeighted, draft.lostOpportunities),
      ),
    },
    {
      title: "Linguagem (aprender)",
      type: "weighted",
      weighted: applyViewFilter(
        resolveWeighted(draft.languageStyleWeighted, draft.languageStyle),
      ),
    },
    {
      title: "Linguagem (falhas)",
      type: "weighted",
      weighted: applyViewFilter(
        resolveWeighted(draft.languageIssuesWeighted, draft.languageIssues),
      ),
      accent: "warn",
    },
    {
      title: "Comportamento de fechamento",
      type: "weighted",
      weighted: applyViewFilter(
        resolveWeighted(draft.closeBehaviorWeighted, draft.closeBehavior),
      ),
    },
    {
      title: "Falhas da abordagem",
      type: "weighted",
      weighted: applyViewFilter(
        resolveWeighted(draft.sellerFaultsWeighted, draft.sellerFaults),
      ),
      accent: "warn",
    },
    { title: "Aberturas", type: "plain", items: draft.openings },
    { title: "Fechamentos", type: "plain", items: draft.closes },
    { title: "Trechos", type: "plain", items: draft.excerpts },
  ];

  const filledDetails = detailBlocks.filter((b) => {
    if (b.type === "weighted") return (b.weighted ?? []).length > 0;
    if (b.type === "plain") return (b.items ?? []).length > 0;
    return Boolean(b.text?.trim());
  });

  const listMaxH = dense ? "max-h-[min(42vh,360px)]" : "max-h-64";

  return (
    <div
      className={
        dense
          ? "flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5"
          : "space-y-4"
      }
    >
      <PlaybookReportMeta chips={metaChips} />

      <PlaybookResultToolbar
        agents={agents}
        filter={viewFilter}
        busy={busy}
        pdfBusy={pdfBusy}
        sentAt={sentAt}
        sendTip={sendTip}
        showFilters={agents.length > 0 || facts.length > 0}
        onFilterChange={setViewFilter}
        onRequestSend={() => setSendConfirmOpen(true)}
        onDownloadPdf={async () => {
          setPdfBusy(true);
          try {
            await downloadPlaybookReportPdf(exportPayload());
          } finally {
            setPdfBusy(false);
          }
        }}
      />

      <ConfirmModal
        open={sendConfirmOpen}
        onOpenChange={setSendConfirmOpen}
        title="Enviar playbook ao bot?"
        description="O runtime recebe este rascunho no webhook playbook_patterns. Confirme se o webhook em Runtime está configurado."
        confirmLabel="Enviar ao bot"
        success
        busy={busy}
        onConfirm={async () => {
          await onSend();
          setSendConfirmOpen(false);
        }}
      />

      <section className="space-y-1.5 rounded-lg border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-3)] p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--grokbott-text-secondary)]">
          Tom
        </h3>
        <p className="text-sm leading-relaxed">{draft.tone || "Sem tom identificado"}</p>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <ResultList title="Faça" items={draft.do} empty="Sem recomendações" accent="ok" />
        <ResultList title="Evite" items={draft.dont} empty="Sem alertas" accent="warn" />
        <ResultWeightedList
          title="Objeções"
          items={objections}
          empty="Nenhuma recorrente"
          listMaxClass={listMaxH}
        />
        <ResultWeightedList
          title="Sinais de compra"
          items={purchaseSignals}
          empty="Nenhum sinal claro"
          listMaxClass={listMaxH}
        />
      </div>

      {filledDetails.length ? (
        <div className="space-y-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => setShowMore((v) => !v)}
          >
            {showMore
              ? "Ocultar detalhes"
              : `Ver mais detalhes (${filledDetails.length})`}
          </Button>
          {showMore ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {filledDetails.map((b) => {
                if (b.type === "weighted") {
                  return (
                    <ResultWeightedList
                      key={b.title}
                      title={b.title}
                      items={b.weighted ?? []}
                      accent={b.accent}
                      listMaxClass={listMaxH}
                    />
                  );
                }
                if (b.type === "plain") {
                  return (
                    <ResultList
                      key={b.title}
                      title={b.title}
                      items={b.items}
                      accent={b.accent}
                      scrollable
                    />
                  );
                }
                return <ResultText key={b.title} title={b.title} text={b.text} />;
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ResultText({ title, text }: { title: string; text?: string }) {
  return (
    <section className="space-y-1.5 rounded-lg border border-[var(--grokbott-hairline)] p-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--grokbott-text-secondary)]">
        {title}
      </h3>
      <p className="text-sm leading-relaxed">
        {text?.trim() || <span className="text-[var(--grokbott-text-tertiary)]">Sem dado</span>}
      </p>
    </section>
  );
}

function ResultWeightedList({
  title,
  items,
  empty = "Sem dado",
  accent,
  listMaxClass = "max-h-64",
}: {
  title: string;
  items: PatternWeightedItem[];
  empty?: string;
  accent?: "ok" | "warn";
  listMaxClass?: string;
}) {
  const border =
    accent === "ok"
      ? "border-[var(--grokbott-success)]/25"
      : accent === "warn"
        ? "border-[var(--grokbott-warning)]/25"
        : "border-[var(--grokbott-hairline)]";

  return (
    <section className={`flex flex-col rounded-lg border ${border} p-3 ${listMaxClass}`}>
      <h3 className="shrink-0 text-xs font-semibold uppercase tracking-wide text-[var(--grokbott-text-secondary)]">
        {title}
        {items.length ? (
          <span className="ml-1 font-normal normal-case">({items.length})</span>
        ) : null}
      </h3>
      {items.length ? (
        <ul className="mt-1.5 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 text-sm leading-snug">
          {items.map((item, i) => {
            const pct = pctOfSignalTotal(item.count, items);
            const signalTotal = items.reduce((s, it) => s + Math.max(1, it.count), 0);
            return (
              <li key={`${title}-${i}`} className="flex gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--grokbott-accent-sunset)]" />
                <span className="min-w-0 break-words text-[var(--grokbott-text-primary)]">
                  {item.text}
                  {pct != null && signalTotal > 1 ? (
                    <span className="text-[var(--grokbott-text-secondary)]">
                      {" "}
                      ({pct}%)
                    </span>
                  ) : null}
                  {item.count > 1 ? (
                    <span className="text-xs text-[var(--grokbott-text-tertiary)]">
                      {" "}
                      , {item.count} conv.
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1.5 text-sm text-[var(--grokbott-text-tertiary)]">{empty}</p>
      )}
    </section>
  );
}

function ResultList({
  title,
  items,
  empty = "Sem dado",
  accent,
  scrollable,
}: {
  title: string;
  items?: string[];
  empty?: string;
  accent?: "ok" | "warn";
  scrollable?: boolean;
}) {
  const list = items ?? [];
  const border =
    accent === "ok"
      ? "border-[var(--grokbott-success)]/25"
      : accent === "warn"
        ? "border-[var(--grokbott-warning)]/25"
        : "border-[var(--grokbott-hairline)]";

  return (
    <section
      className={`space-y-1.5 rounded-lg border ${border} p-3 ${scrollable ? "flex max-h-64 flex-col" : ""}`}
    >
      <h3 className="shrink-0 text-xs font-semibold uppercase tracking-wide text-[var(--grokbott-text-secondary)]">
        {title}
        {list.length ? (
          <span className="ml-1 font-normal normal-case">({list.length})</span>
        ) : null}
      </h3>
      {list.length ? (
        <ul
          className={
            scrollable
              ? "mt-0 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 text-sm leading-snug"
              : "space-y-1.5 text-sm leading-snug text-[var(--grokbott-text-secondary)]"
          }
        >
          {list.map((item, i) => (
            <li key={`${title}-${i}`} className="flex gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--grokbott-accent-sunset)]" />
              <span className="min-w-0 break-words text-[var(--grokbott-text-primary)]">
                {item}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--grokbott-text-tertiary)]">{empty}</p>
      )}
    </section>
  );
}