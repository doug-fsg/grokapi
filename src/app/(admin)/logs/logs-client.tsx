"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LogsCrmPanel } from "@/app/(admin)/logs/logs-crm-panel";
import { LogsEventsPanel } from "@/app/(admin)/logs/logs-events-panel";
import { LogsPendingBanner } from "@/app/(admin)/logs/logs-pending-banner";
import { LogsSegmentTabs } from "@/app/(admin)/logs/logs-segment-tabs";
import type { Bot, LogRow, PendingTurn } from "@/app/(admin)/logs/log-types";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type MainTab = "events" | "crm";
type ViewMode = "list" | "timeline";

export function LogsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [bots, setBots] = useState<Bot[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [pending, setPending] = useState<PendingTurn[]>([]);
  const [grokbotId, setGrokbotId] = useState(() => searchParams.get("grokbotId")?.trim() || "");
  const [conversationId, setConversationId] = useState(
    () => searchParams.get("conversationId")?.trim() || "",
  );
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [mainTab, setMainTab] = useState<MainTab>(
    () => (searchParams.get("tab") === "crm" ? "crm" : "events"),
  );
  const [view, setView] = useState<ViewMode>(
    () => (searchParams.get("view") === "timeline" ? "timeline" : "list"),
  );
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<LogRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const syncUrl = useCallback(
    (patch: Partial<{ grokbotId: string; conversationId: string; view: ViewMode; tab: MainTab }>) => {
      const params = new URLSearchParams(searchParams.toString());
      const gid = patch.grokbotId ?? grokbotId;
      const cid = patch.conversationId ?? conversationId;
      const v = patch.view ?? view;
      const tab = patch.tab ?? mainTab;
      if (gid) params.set("grokbotId", gid);
      else params.delete("grokbotId");
      if (cid) params.set("conversationId", cid);
      else params.delete("conversationId");
      if (v === "timeline") params.set("view", "timeline");
      else params.delete("view");
      if (tab === "crm") params.set("tab", "crm");
      else params.delete("tab");
      router.replace(`/logs?${params.toString()}`, { scroll: false });
    },
    [conversationId, grokbotId, mainTab, router, searchParams, view],
  );

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (grokbotId) params.set("grokbotId", grokbotId);
      if (conversationId) params.set("conversationId", conversationId);
      if (kind) params.set("kind", kind);
      if (q.trim()) params.set("q", q.trim());
      params.set("limit", conversationId ? "250" : "120");

      const pendingParams = new URLSearchParams();
      if (grokbotId) pendingParams.set("grokbotId", grokbotId);
      if (conversationId) pendingParams.set("conversationId", conversationId);

      const [r, pr] = await Promise.all([
        fetch(`/api/admin/logs?${params}`),
        fetch(`/api/admin/logs/pending?${pendingParams}`),
      ]);
      const j = await r.json();
      const pj = await pr.json();
      if (!r.ok) throw new Error(j.error ?? "Falha ao carregar logs");
      setLogs(j.logs ?? []);
      setBots(j.bots ?? []);
      setPending(pr.ok ? (pj.pending ?? []) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro");
    } finally {
      setLoading(false);
    }
  }, [grokbotId, conversationId, kind, q]);

  useEffect(() => {
    void fetch("/api/admin/logs?limit=1")
      .then((r) => r.json())
      .then((j) => setBots(j.bots ?? []))
      .catch(() => undefined);
  }, []);

  const loadPending = useCallback(async () => {
    const pendingParams = new URLSearchParams();
    if (grokbotId) pendingParams.set("grokbotId", grokbotId);
    if (conversationId) pendingParams.set("conversationId", conversationId);
    const pr = await fetch(`/api/admin/logs/pending?${pendingParams}`);
    const pj = await pr.json();
    if (pr.ok) setPending(pj.pending ?? []);
  }, [grokbotId, conversationId]);

  useEffect(() => {
    void loadPending();
  }, [loadPending]);

  useEffect(() => {
    if (mainTab === "events") void loadEvents();
  }, [loadEvents, mainTab]);

  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-5">
      <header className="logs-hero flex flex-wrap items-stretch justify-between gap-4 px-5 py-4 md:px-6">
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--grokbott-accent-sunset-soft)]">
              Observabilidade
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--grokbott-text-primary)] md:text-[1.65rem]">
              Logs
            </h1>
            <p className="mt-1 max-w-lg text-sm leading-relaxed text-[var(--grokbott-text-secondary)]">
              Relay, tools, follow-up CRM e turnos em aberto — horário de Brasília.
            </p>
          </div>
          <LogsSegmentTabs
            value={mainTab}
            options={[
              { id: "events", label: "Eventos" },
              { id: "crm", label: "Follow-up CRM" },
            ]}
            onChange={(tab: MainTab) => {
              setMainTab(tab);
              syncUrl({ tab });
            }}
          />
        </div>
        <div className="flex flex-col items-end justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gb-lift border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-1)]"
            disabled={loading && mainTab === "events"}
            onClick={() => void loadEvents()}
          >
            Atualizar
          </Button>
          <div className="flex flex-wrap justify-end gap-2">
            <StatPill label="Eventos" value={mainTab === "events" ? String(logs.length) : "—"} />
            <StatPill
              label="Aguardando Grok"
              value={String(pending.length)}
              tone={pending.length > 0 ? "warn" : "default"}
            />
          </div>
        </div>
      </header>

      <div className="logs-filter-rail flex flex-wrap items-end gap-3 px-4 py-3.5">
        <FilterField label="Bot" className="min-w-[180px] flex-1">
          <select
            className="h-9 w-full rounded-md border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-1)] px-2.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-[var(--grokbott-accent-dusk)]/40"
            value={grokbotId}
            onChange={(e) => {
              setGrokbotId(e.target.value);
              syncUrl({ grokbotId: e.target.value });
            }}
          >
            <option value="">Todos</option>
            {bots.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Conversa" className="w-28 sm:w-32">
          <Input
            className="h-9 border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-1)] shadow-sm"
            value={conversationId}
            onChange={(e) => setConversationId(e.target.value)}
            placeholder="ID"
            onBlur={() => syncUrl({ conversationId: conversationId.trim() })}
            onKeyDown={(e) => {
              if (e.key === "Enter") syncUrl({ conversationId: conversationId.trim() });
            }}
          />
        </FilterField>
        {mainTab === "events" ? (
          <>
            <FilterField label="Filtro" className="min-w-[140px]">
              <select
                className="h-9 w-full rounded-md border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-1)] px-2.5 text-sm shadow-sm"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                <option value="">Todos</option>
                <option value="turn">Turnos</option>
                <option value="relay">Relay</option>
                <option value="responses">Respostas</option>
                <option value="tools">Tools</option>
                <option value="crm">CRM (tools)</option>
                <option value="nudge">Lembretes</option>
                <option value="errors">Erros</option>
              </select>
            </FilterField>
            <FilterField label="Visualização" className="min-w-[120px]">
              <select
                className="h-9 w-full rounded-md border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-1)] px-2.5 text-sm shadow-sm"
                value={view}
                onChange={(e) => {
                  const v = e.target.value as ViewMode;
                  setView(v);
                  syncUrl({ view: v });
                }}
              >
                <option value="list">Lista</option>
                <option value="timeline">Timeline</option>
              </select>
            </FilterField>
            <FilterField label="Busca" className="min-w-[160px] flex-[2]">
              <Input
                className="h-9 border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-1)] shadow-sm"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Payload…"
                onKeyDown={(e) => {
                  if (e.key === "Enter") void loadEvents();
                }}
              />
            </FilterField>
          </>
        ) : null}
      </div>

      {mainTab === "events" ? (
        <LogsPendingBanner
          pending={pending}
          onPickConversation={(cid) => {
            setConversationId(cid);
            setView("timeline");
            syncUrl({ conversationId: cid, view: "timeline" });
          }}
        />
      ) : null}

      {error ? <p className="text-sm text-[var(--grokbott-danger)]">{error}</p> : null}

      {mainTab === "crm" ? (
        <LogsCrmPanel grokbotId={grokbotId} conversationId={conversationId} />
      ) : (
        <LogsEventsPanel
          logs={logs}
          loading={loading}
          view={view}
          conversationId={conversationId}
          selected={selected}
          onSelect={setSelected}
          onPickConversation={(cid) => {
            setConversationId(cid);
            setView("timeline");
            syncUrl({ conversationId: cid, view: "timeline" });
          }}
        />
      )}

      {mainTab === "events" && grokbotId && selected ? (
        <div className="flex justify-end">
          <Button type="button" size="sm" variant="danger" onClick={() => setConfirmClear(true)}>
            Limpar logs deste bot
          </Button>
        </div>
      ) : null}

      <ConfirmModal
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Limpar logs?"
        description="Apaga eventos deste bot. O CRM em follow-up não é apagado."
        confirmLabel="Limpar"
        danger
        busy={clearing}
        onConfirm={async () => {
          setClearing(true);
          try {
            await fetch(`/api/admin/logs?grokbotId=${grokbotId}`, { method: "DELETE" });
            setSelected(null);
            setConfirmClear(false);
            void loadEvents();
          } finally {
            setClearing(false);
          }
        }}
      />
    </div>
  );
}

function FilterField({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`space-y-1 ${className ?? ""}`}>
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--grokbott-text-secondary)]">
        {label}
      </span>
      {children}
    </label>
  );
}

function StatPill({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "warn";
}) {
  return (
    <div
      className={`logs-stat min-w-[7.5rem] px-3 py-2 text-right ${
        tone === "warn" ? "border-[rgb(var(--amber-6))]/50" : ""
      }`}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--grokbott-text-secondary)]">
        {label}
      </p>
      <p
        className={`tabular-nums text-xl font-semibold leading-tight ${
          tone === "warn" && value !== "0"
            ? "text-[rgb(var(--amber-11))]"
            : "text-[var(--grokbott-text-primary)]"
        }`}
      >
        {value}
      </p>
    </div>
  );
}