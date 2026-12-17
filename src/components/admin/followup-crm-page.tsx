"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { CrmActionRow } from "@/lib/crm/store";
import type { CrmLeadSnapshot } from "@/lib/crm/types";
import { formatLogInstant } from "@/lib/datetime/br";

type View = "leads" | "actions";

function fmtInstant(iso: string | null | undefined) {
  if (!iso) return "—";
  return formatLogInstant(iso).label;
}

export function FollowupCrmPage({ grokbotId }: { grokbotId: string }) {
  const [view, setView] = useState<View>("leads");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [leads, setLeads] = useState<CrmLeadSnapshot[]>([]);
  const [actions, setActions] = useState<CrmActionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const q = new URLSearchParams({
        view,
        page: String(page),
        limit: String(pageSize),
      });
      const r = await fetch(`/api/admin/grokbots/${grokbotId}/crm?${q}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha ao carregar");
      setTotal(j.total ?? 0);
      if (view === "leads") setLeads(j.items ?? []);
      else setActions(j.items ?? []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro");
    } finally {
      setLoading(false);
    }
  }, [grokbotId, view, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [view]);

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-[var(--grokbott-text-secondary)]">
            <Link href={`/grokbots/${grokbotId}`} className="hover:underline">
              ← ManyTalks Bot
            </Link>
          </p>
          <h1 className="mt-1 text-2xl font-semibold">Follow-up (CRM)</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--grokbott-text-secondary)]">
            Leads e histórico de ações por conversa. O Grok atualiza via{" "}
            <code className="text-xs">update_lead</code> e{" "}
            <code className="text-xs">log_lead_action</code>; cada mensagem no relay traz o campo{" "}
            <code className="text-xs">lead</code>.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={view === "leads" ? "default" : "outline"}
            onClick={() => setView("leads")}
          >
            Leads
          </Button>
          <Button
            type="button"
            size="sm"
            variant={view === "actions" ? "default" : "outline"}
            onClick={() => setView("actions")}
          >
            Ações
          </Button>
        </div>
      </div>

      {err ? (
        <p className="text-sm text-[var(--grokbott-danger)]">{err}</p>
      ) : null}

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          {view === "leads" ? (
            <table className="w-full min-w-[1200px] text-left text-xs">
              <thead className="border-b border-border bg-[var(--grokbott-surface-2)] text-[var(--grokbott-text-secondary)]">
                <tr>
                  {[
                    "ID",
                    "Nome",
                    "Data 1º contato",
                    "Última interação",
                    "Tentativas follow-up",
                    "Próximo follow-up",
                    "Status",
                    "Temperatura",
                    "Conversation ID",
                    "Contact ID",
                    "WhatsApp",
                    "Confiança",
                    "Ramo",
                    "Cidade",
                    "Tipo",
                    "Resumo / Observações",
                  ].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && !leads.length ? (
                  <tr>
                    <td colSpan={16} className="px-3 py-8 text-center text-sm text-[var(--grokbott-text-secondary)]">
                      Carregando…
                    </td>
                  </tr>
                ) : null}
                {!loading && !leads.length ? (
                  <tr>
                    <td colSpan={16} className="px-3 py-8 text-center text-sm text-[var(--grokbott-text-secondary)]">
                      Nenhum lead ainda. Aparece na primeira mensagem relay ou quando o Grok gravar a ficha.
                    </td>
                  </tr>
                ) : null}
                {leads.map((l) => (
                  <tr key={l.id} className="border-b border-border/60 align-top">
                    <td className="px-3 py-2 font-mono text-[10px]">{l.id.slice(0, 8)}</td>
                    <td className="px-3 py-2">{l.name ?? "—"}</td>
                    <td className="px-3 py-2 whitespace-nowrap font-mono text-[10px]">
                      {fmtInstant(l.first_contact_at)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap font-mono text-[10px]">
                      {fmtInstant(l.last_interaction_at)}
                    </td>
                    <td className="px-3 py-2 text-center tabular-nums">{l.followup_attempts}</td>
                    <td className="px-3 py-2 whitespace-nowrap font-mono text-[10px]">
                      {fmtInstant(l.next_followup_at)}
                    </td>
                    <td className="px-3 py-2">{l.status ?? "—"}</td>
                    <td className="px-3 py-2">{l.temperature ?? "—"}</td>
                    <td className="px-3 py-2 font-mono">{l.conversation_id}</td>
                    <td className="px-3 py-2">{l.contact_id ?? "—"}</td>
                    <td className="px-3 py-2">{l.whatsapp ?? "—"}</td>
                    <td className="px-3 py-2">{l.confidence ?? "—"}</td>
                    <td className="px-3 py-2">{l.branch ?? "—"}</td>
                    <td className="px-3 py-2">{l.city ?? "—"}</td>
                    <td className="px-3 py-2">{l.lead_type ?? "—"}</td>
                    <td className="max-w-xs px-3 py-2 text-[11px] leading-relaxed">{l.summary_notes ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[1100px] text-left text-xs">
              <thead className="border-b border-border bg-[var(--grokbott-surface-2)] text-[var(--grokbott-text-secondary)]">
                <tr>
                  {[
                    "Data",
                    "Hora",
                    "Tipo",
                    "ID Lead",
                    "Nome",
                    "Conversation ID",
                    "Quem iniciou",
                    "O que foi feito",
                    "Resultado",
                    "Próximo passo",
                    "Marcadores",
                  ].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && !actions.length ? (
                  <tr>
                    <td colSpan={11} className="px-3 py-8 text-center text-sm text-[var(--grokbott-text-secondary)]">
                      Carregando…
                    </td>
                  </tr>
                ) : null}
                {!loading && !actions.length ? (
                  <tr>
                    <td colSpan={11} className="px-3 py-8 text-center text-sm text-[var(--grokbott-text-secondary)]">
                      Nenhuma ação registrada ainda.
                    </td>
                  </tr>
                ) : null}
                {actions.map((a) => (
                  <tr key={a.id} className="border-b border-border/60 align-top">
                    <td className="px-3 py-2 whitespace-nowrap">{a.date}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{a.time}</td>
                    <td className="px-3 py-2">{a.tipo}</td>
                    <td className="px-3 py-2 font-mono text-[10px]">{a.lead_id.slice(0, 8)}</td>
                    <td className="px-3 py-2">{a.lead_name ?? "—"}</td>
                    <td className="px-3 py-2 font-mono">{a.conversation_id}</td>
                    <td className="px-3 py-2">{a.initiated_by}</td>
                    <td className="max-w-xs px-3 py-2 leading-relaxed">{a.what_done}</td>
                    <td className="max-w-xs px-3 py-2">{a.outcome ?? "—"}</td>
                    <td className="max-w-xs px-3 py-2">{a.next_step ?? "—"}</td>
                    <td className="px-3 py-2">{a.markers.length ? a.markers.join(", ") : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <div className="flex items-center justify-between text-sm text-[var(--grokbott-text-secondary)]">
        <span>
          {total ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} de ${total}` : "0 registros"}
        </span>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
            Anterior
          </Button>
          <span className="flex items-center px-2">
            {page} / {pages}
          </span>
          <Button type="button" size="sm" variant="outline" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>
            Próxima
          </Button>
        </div>
      </div>
    </div>
  );
}