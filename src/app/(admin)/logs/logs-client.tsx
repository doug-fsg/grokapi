"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LogsPendingBanner } from "@/app/(admin)/logs/logs-pending-banner";
import { LogsTimeline } from "@/app/(admin)/logs/logs-timeline";
import type { Bot, LogRow, PendingTurn } from "@/app/(admin)/logs/log-types";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatLogInstant } from "@/lib/datetime/br";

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
  const [view, setView] = useState<ViewMode>(
    () => (searchParams.get("view") === "timeline" ? "timeline" : "list"),
  );
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<LogRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    setGrokbotId(searchParams.get("grokbotId")?.trim() || "");
    setConversationId(searchParams.get("conversationId")?.trim() || "");
    if (searchParams.get("view") === "timeline") setView("timeline");
  }, [searchParams]);

  const syncUrl = useCallback(
    (patch: { grokbotId?: string; conversationId?: string; view?: ViewMode }) => {
      const params = new URLSearchParams(searchParams.toString());
      const gid = patch.grokbotId ?? grokbotId;
      const cid = patch.conversationId ?? conversationId;
      const v = patch.view ?? view;
      if (gid) params.set("grokbotId", gid);
      else params.delete("grokbotId");
      if (cid) params.set("conversationId", cid);
      else params.delete("conversationId");
      if (v === "timeline") params.set("view", "timeline");
      else params.delete("view");
      router.replace(`/logs?${params.toString()}`, { scroll: false });
    },
    [conversationId, grokbotId, router, searchParams, view],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (grokbotId) params.set("grokbotId", grokbotId);
      if (conversationId) params.set("conversationId", conversationId);
      if (kind) params.set("kind", kind);
      if (q.trim()) params.set("q", q.trim());
      params.set("limit", conversationId ? "250" : "150");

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
    void load();
  }, [load]);

  const kindBadgeClass = (k: string) => {
    if (k.includes("error")) return "bg-[var(--grokbott-danger)]/20 text-[var(--grokbott-danger)]";
    if (k.startsWith("tool:")) return "bg-[var(--grokbott-accent-dusk)]/20";
    if (k.startsWith("turn:")) return "bg-[rgb(var(--teal-3))]/80 text-[rgb(var(--teal-11))]";
    if (k.startsWith("forward:")) return "bg-[rgb(var(--blue-3))]/60 text-[rgb(var(--blue-11))]";
    if (k.startsWith("nudge:")) return "bg-[rgb(var(--amber-3))]/60 text-[rgb(var(--amber-11))]";
    return "bg-[var(--grokbott-surface-1)]";
  };

  return (
    <div className="space-y-4 p-4 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[rgb(var(--slate-12))] md:text-2xl">
            Observabilidade
          </h1>
          <p className="text-sm text-[rgb(var(--slate-11))]">
            Relay, turnos, lembretes, tools do runtime e respostas — horário de Brasília (BRT).
          </p>
        </div>
        <Button variant="outline" disabled={loading} onClick={() => void load()}>
          Atualizar
        </Button>
      </div>

      <LogsPendingBanner
        pending={pending}
        onPickConversation={(cid) => {
          setConversationId(cid);
          setView("timeline");
          syncUrl({ conversationId: cid, view: "timeline" });
        }}
      />

      <Card className="grid gap-3 md:grid-cols-6">
        <div className="space-y-1 md:col-span-2">
          <Label>ManyTalks Bot</Label>
          <select
            className="h-9 w-full rounded-md border border-input bg-[var(--grokbott-surface-1)] px-2 text-sm"
            value={grokbotId}
            onChange={(e) => {
              setGrokbotId(e.target.value);
              syncUrl({ grokbotId: e.target.value });
            }}
          >
            <option value="">Todos</option>
            {bots.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (#{b.manytalksAccountId})
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label>Conversa (display_id)</Label>
          <Input
            value={conversationId}
            onChange={(e) => setConversationId(e.target.value)}
            placeholder="ex. 17903"
            onKeyDown={(e) => {
              if (e.key === "Enter") syncUrl({ conversationId: conversationId.trim() });
            }}
            onBlur={() => syncUrl({ conversationId: conversationId.trim() })}
          />
        </div>
        <div className="space-y-1">
          <Label>Tipo</Label>
          <select
            className="h-9 w-full rounded-md border border-input bg-[var(--grokbott-surface-1)] px-2 text-sm"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="turn">Turnos (aberto / fechado)</option>
            <option value="relay">Relay → Grok</option>
            <option value="responses">Respostas (Grok / agente)</option>
            <option value="tools">Tools (runtime)</option>
            <option value="nudge">Lembretes reply_overdue</option>
            <option value="errors">Erros</option>
            <option value="forward:outbound">forward:outbound</option>
            <option value="turn:resolved">turn:resolved</option>
            <option value="tool:send_reply">tool:send_reply</option>
            <option value="asaas_payment_confirmed">Asaas pago</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label>Visualização</Label>
          <select
            className="h-9 w-full rounded-md border border-input bg-[var(--grokbott-surface-1)] px-2 text-sm"
            value={view}
            onChange={(e) => {
              const v = e.target.value as ViewMode;
              setView(v);
              syncUrl({ view: v });
            }}
          >
            <option value="list">Lista</option>
            <option value="timeline">Timeline por turno</option>
          </select>
        </div>
        <div className="space-y-1 md:col-span-6">
          <Label>Busca no payload</Label>
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="texto da mensagem, tool, message_id…"
            onKeyDown={(e) => {
              if (e.key === "Enter") void load();
            }}
          />
        </div>
      </Card>

      {error && <p className="text-sm text-[var(--grokbott-danger)]">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="overflow-hidden p-0">
          {view === "timeline" && conversationId ? (
            <LogsTimeline
              logs={logs}
              selectedId={selected?.id ?? null}
              onSelect={setSelected}
            />
          ) : view === "timeline" && !conversationId ? (
            <p className="px-4 py-8 text-center text-sm text-[var(--grokbott-text-secondary)]">
              Informe o ID da conversa para ver a timeline por turno.
            </p>
          ) : (
            <div className="max-h-[70vh] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-[var(--grokbott-surface-2)] text-xs text-[var(--grokbott-text-secondary)]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Quando (BRT)</th>
                    <th className="px-3 py-2 font-medium">Bot</th>
                    <th className="px-3 py-2 font-medium">Tipo</th>
                    <th className="px-3 py-2 font-medium">Resumo</th>
                    <th className="px-3 py-2 font-medium">Conversa</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => {
                    const when = formatLogInstant(l.createdAt);
                    return (
                      <tr
                        key={l.id}
                        className={`cursor-pointer border-t border-[var(--grokbott-hairline)] hover:bg-[var(--grokbott-surface-3)] ${
                          selected?.id === l.id ? "bg-[var(--grokbott-surface-3)]" : ""
                        }`}
                        onClick={() => setSelected(l)}
                      >
                        <td
                          className="whitespace-nowrap px-3 py-2 font-mono text-xs"
                          title={when.title}
                        >
                          {when.label}
                        </td>
                        <td className="px-3 py-2">
                          <Link
                            href={`/grokbots/${l.grokbotId}`}
                            className="underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {l.botName ?? l.grokbotId.slice(0, 8)}
                          </Link>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-xs ${kindBadgeClass(l.kind)}`}
                          >
                            {l.kind}
                          </span>
                        </td>
                        <td className="max-w-[240px] truncate px-3 py-2 text-xs">
                          {l.summary || "—"}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">
                          {l.conversationId ? (
                            <button
                              type="button"
                              className="text-[rgb(var(--blue-11))] hover:underline"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConversationId(l.conversationId!);
                                setView("timeline");
                                syncUrl({ conversationId: l.conversationId!, view: "timeline" });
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
                        colSpan={5}
                        className="px-3 py-8 text-center text-[var(--grokbott-text-secondary)]"
                      >
                        Nenhum log ainda. Quando o bot atender, relay e tools aparecem aqui.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold">Detalhe</h2>
          {!selected ? (
            <p className="text-sm text-[var(--grokbott-text-secondary)]">
              Selecione uma linha para ver o payload completo (redigido).
            </p>
          ) : (
            <>
              <p className="text-xs text-[var(--grokbott-text-secondary)]">
                {selected.kind} · {formatLogInstant(selected.createdAt).label}
                <span className="ml-1" title={formatLogInstant(selected.createdAt).title}>
                  (UTC no tooltip)
                </span>
              </p>
              {selected.summary ? (
                <p className="rounded-md bg-[var(--grokbott-surface-2)] px-2 py-1.5 text-sm">
                  {selected.summary}
                </p>
              ) : null}
              <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap rounded-md border border-[var(--grokbott-hairline)] bg-[var(--grokbott-canvas)] p-3 font-mono text-xs">
                {pretty(selected.payloadRedacted)}
              </pre>
              {grokbotId ? (
                <Button size="sm" variant="danger" onClick={() => setConfirmClear(true)}>
                  Limpar logs deste bot
                </Button>
              ) : null}
            </>
          )}
        </Card>
      </div>

      <ConfirmModal
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Limpar logs?"
        description="Apaga todos os logs deste ManyTalks Bot. Não dá para desfazer."
        confirmLabel="Limpar"
        danger
        busy={clearing}
        onConfirm={async () => {
          setClearing(true);
          try {
            await fetch(`/api/admin/logs?grokbotId=${grokbotId}`, { method: "DELETE" });
            setSelected(null);
            setConfirmClear(false);
            void load();
          } finally {
            setClearing(false);
          }
        }}
      />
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