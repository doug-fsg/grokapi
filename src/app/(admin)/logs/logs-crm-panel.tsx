"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { CrmActionRow } from "@/lib/crm/store";
import type { CrmLeadSnapshot } from "@/lib/crm/types";
import { formatLogInstant } from "@/lib/datetime/br";
import { LogsSegmentTabs } from "@/app/(admin)/logs/logs-segment-tabs";
import { Button } from "@/components/ui/button";

type CrmView = "leads" | "actions";

const LEAD_COLUMNS = [
  "Bot",
  "Nome",
  "Data 1º contato",
  "Última interação",
  "Tentativas follow-up",
  "Próximo follow-up",
  "Status",
  "Temperatura",
  "Conversation ID",
  "Contact ID",
  "ID",
  "WhatsApp",
  "Confiança",
  "Ramo",
  "Cidade",
  "Tipo",
  "CRM",
  "Resumo / Observações",
] as const;

const LEAD_COL_COUNT = LEAD_COLUMNS.length;

function fmtInstantCell(iso: string | null | undefined) {
  if (!iso) return { value: "—", title: undefined as string | undefined };
  const f = formatLogInstant(iso);
  return { value: f.label, title: f.title };
}

function CrmTimingStrip({ lead }: { lead: CrmLeadSnapshot }) {
  const first = fmtInstantCell(lead.first_contact_at);
  const last = fmtInstantCell(lead.last_interaction_at);
  const next = fmtInstantCell(lead.next_followup_at);
  const items = [
    { heading: "Data 1º contato", ...first },
    { heading: "Última interação", ...last },
    { heading: "Tentativas follow-up", value: String(lead.followup_attempts), title: undefined },
    { heading: "Próximo follow-up", ...next },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 border-b border-[var(--grokbott-hairline)]/80 bg-[var(--grokbott-surface-2)]/60 px-4 py-3 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.heading} className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--grokbott-text-secondary)]">
            {item.heading}
          </p>
          <p
            className="mt-0.5 truncate font-mono text-[11px] text-[var(--grokbott-text-primary)] tabular-nums"
            title={item.title}
          >
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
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
          {view === "leads" && !loading && leads[0] && (conversationId || leads.length === 1) ? (
            <CrmTimingStrip lead={leads[0]} />
          ) : null}
          {view === "leads" ? (
            <table className="w-full min-w-[1680px] text-left text-xs">
              <thead className="sticky top-0 z-10 logs-panel-head text-[var(--grokbott-text-secondary)]">
                <tr>
                  {LEAD_COLUMNS.map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && !leads.length ? (
                  <tr>
                    <td
                      colSpan={LEAD_COL_COUNT}
                      className="px-3 py-10 text-center text-[var(--grokbott-text-secondary)]"
                    >
                      Carregando…
                    </td>
                  </tr>
                ) : null}
                {!loading && !leads.length ? (
                  <tr>
                    <td
                      colSpan={LEAD_COL_COUNT}
                      className="px-3 py-10 text-center text-[var(--grokbott-text-secondary)]"
                    >
                      Nenhum lead. Mensagens relay criam linhas automaticamente.
                    </td>
                  </tr>
                ) : null}
                {leads.map((l) => {
                  const first = fmtInstantCell(l.first_contact_at);
                  const last = fmtInstantCell(l.last_interaction_at);
                  const nextFu = fmtInstantCell(l.next_followup_at);
                  return (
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
                      <td
                        className="whitespace-nowrap px-3 py-2 font-mono text-[10px]"
                        title={first.title}
                      >
                        {first.value}
                      </td>
                      <td
                        className="whitespace-nowrap px-3 py-2 font-mono text-[10px]"
                        title={last.title}
                      >
                        {last.value}
                      </td>
                      <td className="px-3 py-2 text-center tabular-nums">{l.followup_attempts}</td>
                      <td
                        className="whitespace-nowrap px-3 py-2 font-mono text-[10px]"
                        title={nextFu.title}
                      >
                        {nextFu.value}
                      </td>
                      <td className="px-3 py-2">{l.status ?? "—"}</td>
                      <td className="px-3 py-2">{l.temperature ?? "—"}</td>
                      <td className="px-3 py-2 font-mono">{l.conversation_id}</td>
                      <td className="px-3 py-2">{l.contact_id ?? "—"}</td>
                      <td className="px-3 py-2 font-mono text-[10px]" title={l.id}>
                        {l.id.slice(0, 8)}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{l.whatsapp ?? "—"}</td>
                      <td className="px-3 py-2">{l.confidence ?? "—"}</td>
                      <td className="px-3 py-2">{l.branch ?? "—"}</td>
                      <td className="px-3 py-2">{l.city ?? "—"}</td>
                      <td className="px-3 py-2">{l.lead_type ?? "—"}</td>
                      <td className="px-3 py-2">
                        {l.crm_sync_recommended ? (
                          <span
                            className="inline-flex items-center gap-1 text-[rgb(var(--amber-11))]"
                            title={
                              l.crm_stale
                                ? "Hora de sincronizar CRM (intervalo mínimo respeitado)"
                                : "Sincronizar CRM"
                            }
                          >
                            <span className="size-1.5 rounded-full bg-[rgb(var(--amber-9))]" />
                            Pendente
                          </span>
                        ) : l.crm_stale ? (
                          <span
                            className="text-[var(--grokbott-text-secondary)]"
                            title="Aguardando intervalo antes de pedir gravação ao Grok"
                          >
                            Aguardando
                          </span>
                        ) : (
                          <span className="text-[var(--grokbott-text-secondary)]">Ok</span>
                        )}
                      </td>
                      <td className="max-w-xs px-3 py-2 text-[11px] leading-relaxed text-[var(--grokbott-text-secondary)]">
                        {l.summary_notes ?? "—"}
                      </td>
                    </tr>
                  );
                })}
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