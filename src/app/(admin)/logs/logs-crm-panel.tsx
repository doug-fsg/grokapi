"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { CrmActionRow } from "@/lib/crm/store";
import type { CrmLeadSnapshot } from "@/lib/crm/types";
import { formatLogInstant } from "@/lib/datetime/br";
import { LogsSegmentTabs } from "@/app/(admin)/logs/logs-segment-tabs";
import { Button } from "@/components/ui/button";

type CrmView = "leads" | "actions";

function fmtDay(iso: string | null | undefined) {
  if (!iso) return "—";
  return formatLogInstant(iso).label.split(" ")[0] ?? "—";
}

export function LogsCrmPanel({
  grokbotId,
  conversationId,
}: {
  grokbotId: string;
  conversationId: string;
}) {
  const [view, setView] = useState<CrmView>("leads");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [leads, setLeads] = useState<CrmLeadSnapshot[]>([]);
  const [actions, setActions] = useState<CrmActionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const pageSize = 40;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const q = new URLSearchParams({
        view,
        page: String(page),
        limit: String(pageSize),
      });
      if (grokbotId) q.set("grokbotId", grokbotId);
      if (conversationId) q.set("conversationId", conversationId);
      const r = await fetch(`/api/admin/logs/crm?${q}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha ao carregar CRM");
      setTotal(j.total ?? 0);
      if (view === "leads") setLeads(j.items ?? []);
      else setActions(j.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro");
    } finally {
      setLoading(false);
    }
  }, [grokbotId, conversationId, view, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [view, grokbotId, conversationId]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LogsSegmentTabs
          value={view}
          options={[
            { id: "leads", label: "Leads" },
            { id: "actions", label: "Ações" },
          ]}
          onChange={setView}
        />
        <p className="tabular-nums text-xs font-medium text-[var(--grokbott-text-secondary)]">
          {loading ? "Carregando…" : `${total} registro(s) · pág. ${page}/${pages}`}
        </p>
      </div>

      {error ? <p className="text-sm text-[var(--grokbott-danger)]">{error}</p> : null}

      <div className="logs-panel">
        <div className="logs-panel-head px-4 py-2.5 text-xs font-semibold text-[var(--grokbott-text-primary)]">
          Follow-up CRM
        </div>
        <div className="max-h-[62vh] overflow-auto">
          {view === "leads" ? (
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="sticky top-0 z-10 logs-panel-head text-[var(--grokbott-text-secondary)]">
                <tr>
                  {["Bot", "Nome", "Status", "Temp.", "Conversa", "Próx. F/U", "CRM", "Resumo"].map(
                    (h) => (
                      <th key={h} className="px-3 py-2.5 font-medium">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {loading && !leads.length ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-10 text-center text-[var(--grokbott-text-secondary)]">
                      Carregando…
                    </td>
                  </tr>
                ) : null}
                {!loading && !leads.length ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-10 text-center text-[var(--grokbott-text-secondary)]">
                      Nenhum lead. Mensagens relay criam linhas automaticamente.
                    </td>
                  </tr>
                ) : null}
                {leads.map((l) => (
                  <tr
                    key={l.id}
                    className="logs-table-row border-t border-[var(--grokbott-hairline)]/80 align-top"
                  >
                    <td className="px-3 py-2">
                      {l.grokbot_id ? (
                        <Link href={`/grokbots/${l.grokbot_id}`} className="hover:underline">
                          {l.bot_name ?? l.grokbot_id.slice(0, 6)}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2">{l.name ?? "—"}</td>
                    <td className="px-3 py-2 text-[var(--grokbott-text-secondary)]">{l.status ?? "—"}</td>
                    <td className="px-3 py-2">{l.temperature ?? "—"}</td>
                    <td className="px-3 py-2 font-mono">{l.conversation_id}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{fmtDay(l.next_followup_at)}</td>
                    <td className="px-3 py-2">
                      {l.crm_stale ? (
                        <span
                          className="inline-flex items-center gap-1 text-[rgb(var(--amber-11))]"
                          title="Cliente falou; CRM não gravado após a mensagem"
                        >
                          <span className="size-1.5 rounded-full bg-[rgb(var(--amber-9))]" />
                          Pendente
                        </span>
                      ) : (
                        <span className="text-[var(--grokbott-text-secondary)]">Ok</span>
                      )}
                    </td>
                    <td className="max-w-[220px] truncate px-3 py-2 text-[11px] leading-relaxed text-[var(--grokbott-text-secondary)]">
                      {l.summary_notes ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[880px] text-left text-xs">
              <thead className="sticky top-0 z-10 logs-panel-head text-[var(--grokbott-text-secondary)]">
                <tr>
                  {["Quando", "Tipo", "Conversa", "Quem", "O que foi feito", "Próximo passo"].map(
                    (h) => (
                      <th key={h} className="px-3 py-2.5 font-medium">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {loading && !actions.length ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-10 text-center text-[var(--grokbott-text-secondary)]">
                      Carregando…
                    </td>
                  </tr>
                ) : null}
                {!loading && !actions.length ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-10 text-center text-[var(--grokbott-text-secondary)]">
                      Nenhuma ação registrada pelo Grok ainda.
                    </td>
                  </tr>
                ) : null}
                {actions.map((a) => {
                  const when = formatLogInstant(a.action_at);
                  return (
                    <tr
                      key={a.id}
                      className="logs-table-row border-t border-[var(--grokbott-hairline)]/80 align-top"
                    >
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[10px]" title={when.title}>
                        {when.label}
                      </td>
                      <td className="px-3 py-2">{a.tipo}</td>
                      <td className="px-3 py-2 font-mono">{a.conversation_id}</td>
                      <td className="px-3 py-2 text-[var(--grokbott-text-secondary)]">{a.initiated_by}</td>
                      <td className="max-w-xs px-3 py-2 leading-relaxed">{a.what_done}</td>
                      <td className="max-w-[160px] truncate px-3 py-2 text-[var(--grokbott-text-secondary)]">
                        {a.next_step ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={page <= 1 || loading}
          onClick={() => setPage((p) => p - 1)}
        >
          Anterior
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={page >= pages || loading}
          onClick={() => setPage((p) => p + 1)}
        >
          Próxima
        </Button>
      </div>
    </div>
  );
}