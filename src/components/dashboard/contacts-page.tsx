"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Loader2, RefreshCw } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import type { DashboardConversationRow } from "@/lib/dashboard/conversation-row";

type InboxOpt = { id: number; name: string | null };

type Payload = {
  rows: DashboardConversationRow[];
  page: number;
  pageSize: number;
  hasMore: boolean;
  fetchedAt: string;
  note: string | null;
  kanbanStages: string[];
  inboxOptions: InboxOpt[];
  error?: string;
  detail?: string;
};

const STATUS_OPTS = [
  { value: "all", label: "Todas" },
  { value: "open", label: "Abertas" },
  { value: "pending", label: "Pendentes" },
  { value: "resolved", label: "Resolvidas" },
] as const;

function convStatusLabel(s: string) {
  const v = s.toLowerCase();
  if (v === "open") return "Aberta";
  if (v === "resolved") return "Resolvida";
  if (v === "pending") return "Pendente";
  return s;
}

function formatWhen(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DashboardContactsPage({ slug, botName }: { slug: string; botName: string }) {
  const [page, setPage] = useState(1);
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_OPTS)[number]["value"]>("all");
  const [stage, setStage] = useState("");
  const [inboxId, setInboxId] = useState("");
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      const next = qInput.trim();
      setQ((prev) => {
        if (prev !== next) setPage(1);
        return next;
      });
    }, 400);
    return () => clearTimeout(t);
  }, [qInput]);

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    p.set("page", String(page));
    p.set("pageSize", "20");
    if (q.length >= 2) p.set("q", q);
    if (status !== "all") p.set("status", status);
    if (stage) p.set("stage", stage);
    if (inboxId) p.set("inboxId", inboxId);
    return p.toString();
  }, [page, q, status, stage, inboxId]);

  const loadGen = useRef(0);

  const load = useCallback(async () => {
    const gen = ++loadGen.current;
    setLoading(true);
    setError("");
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 45_000);
    try {
      const res = await fetch(`/api/d/${slug}/conversations?${queryString}`, {
        cache: "no-store",
        signal: ctrl.signal,
      });
      const json = (await res.json()) as Payload & { error?: string; detail?: string };
      if (gen !== loadGen.current) return;
      if (!res.ok) {
        const msg = json.detail ? `${json.error ?? "Erro"} (${json.detail})` : (json.error ?? "Falha ao carregar contatos.");
        setError(msg);
        setData(null);
        return;
      }
      setData({ ...json, rows: json.rows ?? [] });
    } catch (err) {
      if (gen !== loadGen.current) return;
      if (err instanceof DOMException && err.name === "AbortError") {
        setError("A consulta demorou demais. Tente Atualizar ou use filtros mais específicos.");
      } else {
        setError("Erro de rede ao buscar contatos.");
      }
      setData(null);
    } finally {
      clearTimeout(timeout);
      if (gen === loadGen.current) setLoading(false);
    }
  }, [slug, queryString]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const iv = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void load();
      }
    }, 120_000);
    return () => clearInterval(iv);
  }, [load]);

  const stages = data?.kanbanStages ?? [];
  const inboxes = data?.inboxOptions ?? [];

  return (
    <div className="dash-shell min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <BrandMark size="sm" lede="Contatos" />
            <p className="mt-2 text-sm text-[var(--grokbott-text-secondary)]">
              <Link href={`/d/${slug}`} className="hover:text-[var(--grokbott-accent-sunset)]">
                ← Voltar ao resumo
              </Link>
              <span className="mx-2 text-[var(--grokbott-text-tertiary)]">·</span>
              {botName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => void load()}
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              Atualizar
            </Button>
            <ThemeToggle />
          </div>
        </header>

        <section className="mt-8 rounded-2xl border border-border bg-[var(--grokbott-surface-2)] p-4 sm:p-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
            <div className="min-w-[200px] flex-1">
              <label className="text-xs font-medium text-[var(--grokbott-text-secondary)]">
                Buscar
              </label>
              <Input
                className="mt-1"
                placeholder="Nome, telefone ou e-mail…"
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
              />
            </div>
            <FilterSelect
              label="Conversa"
              value={status}
              onChange={(v) => {
                setStatus(v as typeof status);
                setPage(1);
              }}
              options={STATUS_OPTS.map((o) => ({ value: o.value, label: o.label }))}
            />
            <FilterSelect
              label="Estágio da negociação"
              value={stage}
              onChange={(v) => {
                setStage(v);
                setPage(1);
              }}
              options={[
                { value: "", label: "Todos" },
                ...stages.map((s) => ({ value: s, label: s })),
              ]}
            />
            {inboxes.length > 1 ? (
              <FilterSelect
                label="Inbox"
                value={inboxId}
                onChange={(v) => {
                  setInboxId(v);
                  setPage(1);
                }}
                options={[
                  { value: "", label: "Todos" },
                  ...inboxes.map((i) => ({
                    value: String(i.id),
                    label: i.name ?? `Inbox ${i.id}`,
                  })),
                ]}
              />
            ) : null}
          </div>
          <p className="mt-3 text-xs text-[var(--grokbott-text-tertiary)]">
            Só conversas em que este assistente atuou (mensagem encaminhada ao Grok ou resposta da IA).
            Estágio e etiquetas vêm do último atendimento.{" "}
            {data?.fetchedAt ? `Atualizado: ${formatWhen(data.fetchedAt)}.` : null}
          </p>
          {data?.note ? (
            <p className="mt-2 text-xs text-[var(--grokbott-accent-sunset)]">{data.note}</p>
          ) : null}
          {error ? (
            <p className="mt-2 text-sm text-red-500">{error}</p>
          ) : null}
        </section>

        <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-[var(--grokbott-surface-2)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead className="border-b border-border bg-[var(--grokbott-surface-2)]/80 text-left text-xs font-medium text-[var(--grokbott-text-secondary)]">
                <tr>
                  <th className="px-4 py-3">Contato</th>
                  <th className="w-28 px-4 py-3">Conversa</th>
                  <th className="w-36 px-4 py-3">Estágio</th>
                  <th className="w-28 px-4 py-3">Etiquetas</th>
                  <th className="w-32 px-4 py-3">Pagamento</th>
                  <th className="w-32 px-4 py-3">Atendente</th>
                  <th className="w-36 px-4 py-3">Última atividade</th>
                  <th className="w-28 px-4 py-3">ManyTalks</th>
                </tr>
              </thead>
              <tbody>
                {loading && !(data?.rows?.length) ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-[var(--grokbott-text-secondary)]">
                      <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" />
                      <span className="text-sm">Carregando contatos…</span>
                    </td>
                  </tr>
                ) : null}
                {data?.rows.map((row) => (
                  <tr
                    key={row.conversationId}
                    className="border-t border-border align-top hover:bg-[var(--grokbott-surface-1)]/40"
                  >
                    <td className="px-4 py-3 font-medium">{row.contactName}</td>
                    <td className="px-4 py-3">
                      <StatusPill status={row.convStatus} />
                    </td>
                    <td className="px-4 py-3">
                      {row.negotiationStage ? (
                        <span className="inline-flex rounded-full border border-[var(--grokbott-accent-sunset)]/30 bg-[var(--grokbott-accent-sunset)]/10 px-2 py-0.5 text-xs font-medium text-[var(--grokbott-accent-sunset)]">
                          {row.negotiationStage}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--grokbott-text-tertiary)]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--grokbott-text-secondary)]">
                      {row.labels.length
                        ? row.labels.slice(0, 3).join(", ") +
                          (row.labels.length > 3 ? ` +${row.labels.length - 3}` : "")
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs">{row.paymentSummary ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-[var(--grokbott-text-secondary)]">
                      {row.assignee}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[var(--grokbott-text-secondary)]">
                      {formatWhen(row.lastActivityAt)}
                    </td>
                    <td className="px-4 py-3">
                      <a
                        href={row.conversationUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--grokbott-accent-sunset)] hover:underline"
                      >
                        Abrir
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </td>
                  </tr>
                ))}
                {!loading && data && !data.rows.length ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-sm text-[var(--grokbott-text-secondary)]"
                    >
                      Nenhuma conversa com esses filtros.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
            <p className="text-xs text-[var(--grokbott-text-tertiary)]">
              Página {data?.page ?? page}
              {q.length >= 2 ? " · resultado da busca" : ""}
            </p>
            <Pagination className="justify-end">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    disabled={loading || page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  />
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    disabled={loading || !data?.hasMore}
                    onClick={() => setPage((p) => p + 1)}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </div>
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="min-w-[160px]">
      <label className="text-xs font-medium text-[var(--grokbott-text-secondary)]">{label}</label>
      <select
        className="mt-1 w-full rounded-md border border-border bg-[var(--grokbott-surface-1)] px-3 py-2 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value || "__all"} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const label = convStatusLabel(status);
  const v = status.toLowerCase();
  const tone =
    v === "open"
      ? "text-[var(--grokbott-success)] border-[var(--grokbott-success)]/30 bg-[var(--grokbott-success)]/10"
      : v === "pending"
        ? "text-amber-600 border-amber-500/30 bg-amber-500/10"
        : "text-[var(--grokbott-text-secondary)] border-border bg-[var(--grokbott-surface-1)]";
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${tone}`}
    >
      {label}
    </span>
  );
}