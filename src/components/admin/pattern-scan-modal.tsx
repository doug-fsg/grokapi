"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LabelTip } from "@/components/admin/label-tip";
import { PlaybookCohortSizeField } from "@/components/admin/playbook-cohort-size-field";
import {
  PlaybookModalNav,
  type PlaybookModalTab,
} from "@/components/admin/playbook-modal-nav";
import { LabelPicker } from "@/components/admin/label-picker";
import { PatternScanAnalyses } from "@/components/admin/pattern-scan-analyses";
import {
  PatternScanResults,
  type PatternDraftView,
} from "@/components/admin/pattern-scan-results";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  assertPlaybookFilters,
  defaultPlaybookFilters,
  type PlaybookDepth,
  type PlaybookFilters,
  type PlaybookOutcomeSource,
  type PlaybookStatus,
} from "@/lib/patterns/filters";
import {
  playbookDepthFieldLabel,
  playbookDepthSelectLabel,
  playbookFiltersSummary,
  playbookScanStatusLabel,
} from "@/lib/patterns/playbook-ui";
import { formatEta, type ScanProgress } from "@/lib/patterns/progress";

type ScanView = {
  id: string;
  status: string;
  filtersLabel: string;
  filters?: PlaybookFilters | null;
  draft: PatternDraftView | null;
  modelUsed: string | null;
  sampled: {
    conversations: number;
    messages: number;
    win?: number;
    lose?: number;
    factsCompact?: import("@/lib/patterns/draft-items").PlaybookFactsCompact[];
  } | null;
  progress: ScanProgress | null;
  error: string | null;
  sentAt: string | null;
  createdAt?: string;
};

type HistoryItem = {
  id: string;
  status: string;
  filtersLabel: string;
  summary?: string;
  createdAt: string;
  sentAt: string | null;
  error: string | null;
  sampled: ScanView["sampled"];
  modelUsed: string | null;
  hasDraft: boolean;
};

type Inbox = { id: number; name: string | null };
type View = PlaybookModalTab | "report";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  grokbotId: string;
  botName: string;
};

const selectCls =
  "h-9 w-full rounded-md border border-input bg-[var(--grokbott-surface-1)] px-2 text-sm";

export function PatternScanModal({ open, onOpenChange, grokbotId, botName }: Props) {
  const [filters, setFilters] = useState<PlaybookFilters>(defaultPlaybookFilters());
  const [inboxes, setInboxes] = useState<Inbox[]>([]);
  const [accountLabels, setAccountLabels] = useState<string[]>([]);
  const [kanbanStages, setKanbanStages] = useState<string[]>([]);
  const [latest, setLatest] = useState<ScanView | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [viewing, setViewing] = useState<ScanView | null>(null);
  const [opencodeOk, setOpencodeOk] = useState(false);
  const [working, setWorking] = useState<"scan" | "send" | "cancel" | null>(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("setup");
  const [ownScanId, setOwnScanId] = useState<string | null>(null);
  const initialNavDone = useRef(false);

  const load = useCallback(async (opts?: { light?: boolean }) => {
    const q = opts?.light ? "?light=1" : "";
    const r = await fetch(`/api/admin/grokbots/${grokbotId}/pattern-scan${q}`);
    const j = await r.json();
    if (!r.ok) {
      setError(j.error ?? "Falha ao carregar");
      return;
    }
    if (opts?.light) {
      const latestScan = (j.latest as ScanView) ?? null;
      setLatest(latestScan);
      const selected = (j.selected as ScanView) ?? null;
      if (selected) setViewing(selected);
      return;
    }
    setOpencodeOk(Boolean(j.opencode_configured));
    setInboxes((j.inboxes as Inbox[]) ?? []);
    setAccountLabels(Array.isArray(j.labels) ? (j.labels as string[]) : []);
    setKanbanStages(Array.isArray(j.kanban_stages) ? (j.kanban_stages as string[]) : []);
    const latestScan = (j.latest as ScanView) ?? null;
    setLatest(latestScan);
    setHistory(Array.isArray(j.history) ? (j.history as HistoryItem[]) : []);

    if (!initialNavDone.current) {
      initialNavDone.current = true;
      setView("setup");
    }
  }, [grokbotId]);

  useEffect(() => {
    if (!open) {
      initialNavDone.current = false;
      return;
    }
    setMsg("");
    setError("");
    setViewing(null);
    setOwnScanId(null);
    setFilters(defaultPlaybookFilters());
    initialNavDone.current = false;
    void load();
  }, [open, grokbotId, load]);

  const scanning = latest?.status === "pending" || latest?.status === "running";

  useEffect(() => {
    if (!open || !scanning) return;
    const t = setInterval(() => void load({ light: true }), 2500);
    return () => clearInterval(t);
  }, [open, scanning, load]);

  useEffect(() => {
    if (!ownScanId || !latest) return;
    if (latest.id === ownScanId && latest.status === "ready" && latest.draft) {
      setViewing(latest);
      setView("report");
    }
  }, [ownScanId, latest]);

  const progress = scanning ? latest?.progress : null;

  function patchFilters(partial: Partial<PlaybookFilters>) {
    setFilters((cur) => {
      const next = { ...cur, ...partial };
      if (partial.analyses) {
        next.compareCohorts = partial.analyses.some((a) => a.kind === "close_compare");
      }
      return next;
    });
  }

  async function startScan() {
    const filterErr = assertPlaybookFilters(filters);
    if (filterErr) {
      setError(filterErr);
      return;
    }
    setWorking("scan");
    setError("");
    setMsg("");
    try {
      const r = await fetch(`/api/admin/grokbots/${grokbotId}/pattern-scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filters: { ...filters } }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha");
      setOwnScanId(typeof j.scan_id === "string" ? j.scan_id : null);
      setMsg("Analisando…");
      setView("setup");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha");
    } finally {
      setWorking(null);
    }
  }

  async function sendToBot() {
    const scanId = viewing?.id;
    if (!scanId) return;
    setWorking("send");
    setError("");
    setMsg("");
    try {
      const r = await fetch(`/api/admin/grokbots/${grokbotId}/pattern-scan/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scanId }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha");
      setMsg("Enviado ao bot.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha");
    } finally {
      setWorking(null);
    }
  }

  async function openHistoryItem(id: string) {
    const r = await fetch(`/api/admin/grokbots/${grokbotId}/pattern-scan?scanId=${id}`);
    const j = await r.json();
    if (!r.ok) {
      setError(j.error ?? "Falha ao abrir análise");
      return;
    }
    const scan = j.selected as ScanView | null;
    if (scan?.draft && scan.status === "ready") {
      setViewing({ ...scan, filters: scan.filters ?? null });
      setView("report");
    } else {
      setError(scan?.error || "Essa análise ainda não tem resultado.");
    }
  }

  const source = filters.outcomeSource;
  const filterBlock = assertPlaybookFilters(filters);
  const canAnalyze = opencodeOk && !scanning && working === null && !filterBlock;

  function goToTab(next: PlaybookModalTab) {
    setView(next);
    if (next === "setup") {
      setViewing(null);
    }
  }

  function inboxNameFor(scan: ScanView): string | null {
    const inboxId = scan.filters?.inboxId;
    if (inboxId == null) return null;
    return inboxes.find((i) => i.id === inboxId)?.name ?? null;
  }

  function resultFiltersLabel(scan: ScanView): string | null {
    if (scan.filters) {
      const inboxName =
        scan.filters.inboxId != null
          ? inboxes.find((i) => i.id === scan.filters?.inboxId)?.name
          : null;
      return playbookFiltersSummary(scan.filters, inboxName);
    }
    return scan.filtersLabel || null;
  }

  const isReport = view === "report";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={
          isReport
            ? "flex h-[96vh] max-h-[96vh] max-w-6xl flex-col gap-2 overflow-hidden p-4 sm:p-5"
            : "flex h-[min(82vh,720px)] max-h-[min(82vh,720px)] max-w-6xl flex-col gap-3 overflow-hidden p-6"
        }
      >
        <DialogHeader className={isReport ? "shrink-0 space-y-2" : "space-y-3"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <DialogTitle className="text-lg">Playbook</DialogTitle>
              <p className="mt-0.5 text-sm text-[var(--grokbott-text-secondary)]">{botName}</p>
              <DialogDescription className="sr-only">
                Nova análise ou histórico de análises do playbook.
              </DialogDescription>
            </div>
            {isReport ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setView("history")}
              >
                Voltar ao histórico
              </Button>
            ) : null}
          </div>
          {!isReport ? (
            <PlaybookModalNav
              tab={view === "history" ? "history" : "setup"}
              historyCount={history.length}
              onChange={goToTab}
            />
          ) : null}
        </DialogHeader>

        {error ? (
          <p className="shrink-0 text-sm text-[var(--grokbott-danger)]">{error}</p>
        ) : null}
        {msg && view !== "history" ? (
          <p className="shrink-0 text-sm text-[var(--grokbott-success)]">{msg}</p>
        ) : null}

        {isReport && viewing?.draft ? (
          <PatternScanResults
            dense
            draft={viewing.draft}
            botName={botName}
            scanId={viewing.id}
            createdAt={viewing.createdAt}
            filters={viewing.filters ?? null}
            inboxName={inboxNameFor(viewing)}
            filtersLabel={resultFiltersLabel(viewing)}
            modelUsed={viewing.modelUsed}
            sampled={viewing.sampled}
            sentAt={viewing.sentAt}
            busy={working === "send"}
            onSend={sendToBot}
          />
        ) : view === "history" ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <HistoryList fill items={history} onOpen={(id) => void openHistoryItem(id)} />
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-3">
                <LabelTip
                  label={playbookDepthFieldLabel(filters.compareCohorts)}
                  htmlFor="pb-depth"
                  tip={
                    filters.compareCohorts
                      ? "Quantidade por lado fica em Conversas por lado. Aqui só a profundidade de leitura."
                      : "Quantas conversas entram e quantas mensagens por chat."
                  }
                >
                  <select
                    id="pb-depth"
                    className={selectCls}
                    value={filters.depth}
                    disabled={scanning}
                    onChange={(e) => patchFilters({ depth: e.target.value as PlaybookDepth })}
                  >
                    <option value="rapido">
                      {playbookDepthSelectLabel("rapido", filters.compareCohorts)}
                    </option>
                    <option value="medio">
                      {playbookDepthSelectLabel("medio", filters.compareCohorts)}
                    </option>
                    <option value="profundo">
                      {playbookDepthSelectLabel("profundo", filters.compareCohorts)}
                    </option>
                  </select>
                </LabelTip>
                <LabelTip label="Status" htmlFor="pb-status">
                  <select
                    id="pb-status"
                    className={selectCls}
                    value={filters.status}
                    disabled={scanning}
                    onChange={(e) => patchFilters({ status: e.target.value as PlaybookStatus })}
                  >
                    <option value="resolved">Resolvidas</option>
                    <option value="all">Todas</option>
                    <option value="open">Abertas</option>
                  </select>
                </LabelTip>
                <LabelTip label="Inbox" htmlFor="pb-inbox">
                  <select
                    id="pb-inbox"
                    className={selectCls}
                    value={filters.inboxId ?? ""}
                    disabled={scanning}
                    onChange={(e) =>
                      patchFilters({ inboxId: e.target.value ? Number(e.target.value) : null })
                    }
                  >
                    <option value="">Todas do bot</option>
                    {inboxes.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name ?? `Inbox ${i.id}`}
                      </option>
                    ))}
                  </select>
                </LabelTip>
              </div>

              <div className="grid gap-3">
                <PatternScanAnalyses
                  value={filters.analyses}
                  disabled={scanning}
                  onChange={(analyses) => patchFilters({ analyses })}
                />

                {filters.compareCohorts ? (
                  <>
                    <LabelTip
                      label="Classificar por"
                      htmlFor="pb-src"
                      tip="Define quais conversas entram como fechou ou não fechou."
                    >
                      <select
                        id="pb-src"
                        className={selectCls}
                        value={source}
                        disabled={scanning}
                        title="Automático: resolvidas como fechou e abertas como não fechou, nas inboxes deste bot."
                        onChange={(e) =>
                          patchFilters({
                            outcomeSource: e.target.value as PlaybookOutcomeSource,
                          })
                        }
                      >
                        <option value="auto">Automático</option>
                        <option value="label">Etiqueta</option>
                        <option value="kanban">Kanban</option>
                      </select>
                    </LabelTip>
                    <LabelTip
                      label="Conversas por lado"
                      htmlFor="pb-cohort"
                      tip="Quantidade em cada lado da comparação (fechou e não fechou)."
                    >
                      <PlaybookCohortSizeField
                        value={filters.cohortSize}
                        disabled={scanning}
                        onChange={(cohortSize) => patchFilters({ cohortSize })}
                      />
                    </LabelTip>
                    {source === "label" ? (
                      <>
                        <div className="space-y-1">
                          <Label>Etiqueta fechou</Label>
                          <LabelPicker
                            options={accountLabels}
                            value={filters.winLabels}
                            disabled={scanning}
                            max={8}
                            emptyHint="Obrigatório ao menos um lado."
                            onChange={(winLabels) => patchFilters({ winLabels })}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Etiqueta não fechou</Label>
                          <LabelPicker
                            options={accountLabels}
                            value={filters.loseLabels}
                            disabled={scanning}
                            max={8}
                            emptyHint="Obrigatório ao menos um lado."
                            onChange={(loseLabels) => patchFilters({ loseLabels })}
                          />
                        </div>
                      </>
                    ) : null}
                    {source === "kanban" ? (
                      <>
                        <StageSelect
                          label="Etapa fechou"
                          stages={kanbanStages}
                          value={filters.winStages[0] ?? ""}
                          disabled={scanning}
                          onChange={(v) => patchFilters({ winStages: v ? [v] : [] })}
                        />
                        <StageSelect
                          label="Etapa não fechou"
                          stages={kanbanStages}
                          value={filters.loseStages[0] ?? ""}
                          disabled={scanning}
                          onChange={(v) => patchFilters({ loseStages: v ? [v] : [] })}
                        />
                      </>
                    ) : null}
                  </>
                ) : (
                  <div className="space-y-1">
                    <Label>Etiquetas (opcional)</Label>
                    <LabelPicker
                      options={accountLabels}
                      value={filters.labels}
                      disabled={scanning}
                      max={8}
                      emptyHint="Nenhuma etiqueta na account."
                      onChange={(labels) => patchFilters({ labels })}
                    />
                  </div>
                )}
              </div>
            </div>

            {progress ? (
              <div className="space-y-2 rounded-md border border-[var(--grokbott-hairline)] p-3">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{progress.percent}%</span>
                  <span className="text-xs text-[var(--grokbott-text-secondary)]">
                    {formatEta(progress)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--grokbott-surface-2)]">
                  <div
                    className="h-full bg-[var(--grokbott-accent-sunset)] transition-[width] duration-500"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>
                <p className="text-sm text-[var(--grokbott-text-secondary)]">{progress.label}</p>
              </div>
            ) : null}

            {!opencodeOk ? (
              <p
                className="rounded-md border border-[var(--grokbott-warning)]/40 bg-[var(--grokbott-surface-2)] px-3 py-2 text-sm text-[var(--grokbott-text-secondary)]"
                title="Instale @opencode/cli globalmente e execute opencode auth login."
              >
                OpenCode necessário para analisar (detalhes no hover).
              </p>
            ) : null}

            {filterBlock && !scanning ? (
              <p className="text-sm text-[var(--grokbott-danger)]">{filterBlock}</p>
            ) : null}
            </div>

            <DialogFooter className="shrink-0 border-t border-[var(--grokbott-hairline)] pt-3">
              {scanning ? (
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={working !== null}
                  onClick={async () => {
                    setWorking("cancel");
                    try {
                      const r = await fetch(
                        `/api/admin/grokbots/${grokbotId}/pattern-scan/cancel`,
                        {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ scanId: latest?.id }),
                        },
                      );
                      const j = await r.json();
                      if (!r.ok) throw new Error(j.error ?? "Falha ao cancelar");
                      setMsg("Análise cancelada.");
                      await load();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Falha ao cancelar");
                    } finally {
                      setWorking(null);
                    }
                  }}
                >
                  {working === "cancel" ? "Cancelando…" : "Cancelar"}
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={!canAnalyze}
                  onClick={() => void startScan()}
                >
                  {working === "scan" ? "Iniciando…" : "Analisar"}
                </Button>
              )}
            </DialogFooter>
          </>
        )}

      </DialogContent>
    </Dialog>
  );
}

function StageSelect({
  label,
  stages,
  value,
  disabled,
  onChange,
}: {
  label: string;
  stages: string[];
  value: string;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <select
        className={selectCls}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Selecione</option>
        {stages.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      {!stages.length ? (
        <p className="text-xs text-[var(--grokbott-text-secondary)]">
          Nenhuma etapa no kanban deste bot.
        </p>
      ) : null}
    </div>
  );
}

function HistoryList({
  items,
  onOpen,
  fill,
}: {
  items: HistoryItem[];
  onOpen: (id: string) => void;
  fill?: boolean;
}) {
  if (!items.length) {
    return (
      <p
        className={
          fill
            ? "flex flex-1 items-center justify-center text-sm text-[var(--grokbott-text-secondary)]"
            : "text-sm text-[var(--grokbott-text-secondary)]"
        }
      >
        Nenhuma análise ainda.
      </p>
    );
  }
  return (
    <ul
      className={
        fill
          ? "min-h-0 flex-1 space-y-2 overflow-y-auto pr-1"
          : "max-h-[min(60vh,520px)] space-y-2 overflow-y-auto pr-1"
      }
    >
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            className="w-full rounded-md border border-[var(--grokbott-hairline)] px-3 py-2 text-left text-sm hover:bg-[var(--grokbott-surface-3)]"
            onClick={() => onOpen(item.id)}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-medium">{playbookScanStatusLabel(item.status)}</span>
              {item.sentAt ? (
                <span className="rounded bg-[var(--grokbott-success)]/15 px-1.5 py-0.5 text-xs text-[var(--grokbott-success)]">
                  Enviado ao bot
                </span>
              ) : item.status === "ready" ? (
                <span className="rounded bg-[var(--grokbott-surface-3)] px-1.5 py-0.5 text-xs text-[var(--grokbott-text-secondary)]">
                  Rascunho
                </span>
              ) : null}
              <span className="text-xs text-[var(--grokbott-text-secondary)]">
                {new Date(item.createdAt).toLocaleString("pt-BR")}
              </span>
            </div>
            <span className="mt-1 block text-xs text-[var(--grokbott-text-secondary)]">
              {item.summary ?? item.filtersLabel}
              {item.sampled ? ` · ${item.sampled.conversations} conversas` : null}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
