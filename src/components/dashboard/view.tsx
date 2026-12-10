"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  MessageSquare,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand/brand-mark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ReliableAnalyticsChart } from "@/components/dashboard/reliable-analytics-chart";
import type { ReliableDashboardAnalytics } from "@/lib/dashboard/analytics/load";

type Kpis = {
  messagesHandled: number;
  messagesForwarded?: number;
  kanbanMoves?: number;
  chargesCreated: number;
  interested?: number;
  coldFromPublicos?: number;
  coldDispatches?: number;
  provoked?: number;
  approaches?: { day: string; frios: number; provocados: number }[];
  paidCount: number;
  paidAmount: number;
  ticketMedio: number;
  payments: { id: string; status: string | null; amount: string | null }[];
};

const BRL = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function DashboardView({
  slug,
  name,
  kpis,
  analytics,
}: {
  slug: string;
  name: string;
  kpis: Kpis;
  analytics: ReliableDashboardAnalytics;
}) {
  const month = new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const conversion =
    analytics.summary.conversionPercent ??
    (kpis.interested && kpis.interested > 0
      ? Math.round((kpis.paidCount / kpis.interested) * 100)
      : 0);
  const kanban = kpis.kanbanMoves ?? 0;
  const interested = kpis.interested ?? 0;
  const cold = kpis.coldFromPublicos ?? 0;
  const provoked = kpis.provoked ?? 0;
  const maxFunnel = Math.max(
    kpis.messagesHandled,
    interested,
    cold,
    provoked,
    kpis.paidCount,
    1,
  );

  return (
    <div className="dash-shell min-h-screen">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <BrandMark size="sm" lede="Desempenho" />
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--grokbott-success)]/30 bg-[var(--grokbott-success)]/10 px-2.5 py-1 text-xs text-[var(--grokbott-success)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--grokbott-success)]" />
              IA em operação
            </span>
            <ThemeToggle />
          </div>
        </header>

        <section className="mt-10 grid gap-8 lg:grid-cols-[1.35fr_0.65fr] lg:items-end">
          <div>
            <p className="text-sm capitalize text-[var(--grokbott-text-secondary)]">{month}</p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
              {name}
            </h1>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-[var(--grokbott-text-secondary)]">
              Resultados do assistente: atendimentos, interesse e o que já entrou no caixa.
            </p>
          </div>
          <div className="dash-hero-card relative overflow-hidden rounded-2xl border border-border p-6 sm:p-8">
            <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[var(--grokbott-accent-sunset)]/20 blur-3xl" />
            <p className="relative text-xs font-medium uppercase tracking-[0.14em] text-[var(--grokbott-text-secondary)]">
              Recebido
            </p>
            <p className="relative mt-3 font-display text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">
              <CountUp value={kpis.paidAmount} format={BRL} />
            </p>
            <div className="relative mt-4 flex flex-wrap gap-4 text-sm text-[var(--grokbott-text-secondary)]">
              <span>
                Ticket médio{" "}
                <strong className="text-[var(--grokbott-text-primary)]">{BRL(kpis.ticketMedio)}</strong>
              </span>
              <span>
                Conversão (atendida → paga){" "}
                <strong className="text-[var(--grokbott-accent-sunset)]">{conversion}%</strong>
              </span>
            </div>
          </div>
        </section>

        <section className="mt-8 grid gap-3 sm:grid-cols-3">
          <Metric
            icon={MessageSquare}
            label="Respostas da IA"
            value={kpis.messagesHandled}
            hint="Quantas mensagens o assistente enviou (repete na mesma conversa)"
          />
          <Metric
            icon={Sparkles}
            label="Conversas atendidas"
            value={interested}
            hint={`${cold} da lista de Públicos · ${provoked} inbound`}
          />
          <Metric
            icon={Wallet}
            label="Pagamentos confirmados"
            value={kpis.paidCount}
            hint="Status recebido / pago"
            accent
          />
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-5">
          <div className="rounded-2xl border border-border bg-[var(--grokbott-surface-2)] p-6 lg:col-span-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--grokbott-accent-sunset)]" />
              <h2 className="font-display text-lg font-semibold">Funil da IA</h2>
            </div>
            <p className="mt-1 text-sm text-[var(--grokbott-text-secondary)]">
              Origem das {interested} conversas atendidas (Públicos + inbound = total).
            </p>
            <div className="mt-6 space-y-5">
              <FunnelRow
                label="Públicos (lista fria)"
                value={cold}
                max={maxFunnel}
                tone="muted"
              />
              <FunnelRow label="Inbound (chamou sozinho)" value={provoked} max={maxFunnel} tone="mid" />
              {kanban > 0 ? (
                <FunnelRow label="Funil (kanban)" value={kanban} max={maxFunnel} tone="mid" />
              ) : null}
              <FunnelRow
                label="Recebeu"
                value={kpis.paidCount}
                max={maxFunnel}
                tone="hot"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-[var(--grokbott-surface-2)] p-6 lg:col-span-2">
            <h2 className="font-display text-lg font-semibold">Em uma frase</h2>
            <p className="mt-4 text-sm leading-7 text-[var(--grokbott-text-secondary)]">
              {kpis.messagesHandled === 0 && kpis.paidCount === 0 ? (
                <>
                  O painel já está pronto. Assim que a IA atender, os números sobem aqui.
                </>
              ) : (
                <>
                  O assistente enviou{" "}
                  <strong className="text-[var(--grokbott-text-primary)]">
                    {kpis.messagesHandled}
                  </strong>{" "}
                  respostas em{" "}
                  <strong className="text-[var(--grokbott-text-primary)]">{interested}</strong>{" "}
                  conversas —{" "}
                  <strong className="text-[var(--grokbott-text-primary)]">{cold}</strong> vindas
                  da lista de Públicos e{" "}
                  <strong className="text-[var(--grokbott-text-primary)]">{provoked}</strong> por
                  inbound — e confirmou{" "}
                  <strong className="text-[var(--grokbott-accent-sunset)]">{kpis.paidCount}</strong>{" "}
                  pagamentos —{" "}
                  <strong className="text-[var(--grokbott-text-primary)]">
                    {BRL(kpis.paidAmount)}
                  </strong>{" "}
                  no total.
                </>
              )}
            </p>
            <div className="mt-6 rounded-xl border border-[var(--grokbott-accent-sunset)]/25 bg-[var(--grokbott-accent-sunset)]/10 p-4">
              <p className="text-xs uppercase tracking-[0.12em] text-[var(--grokbott-accent-sunset)]">
                Destaque
              </p>
              <p className="mt-2 font-display text-2xl font-semibold tabular-nums">
                {BRL(kpis.ticketMedio)}
              </p>
              <p className="mt-1 text-xs text-[var(--grokbott-text-secondary)]">Ticket médio pago</p>
            </div>
          </div>
        </section>

        <ReliableAnalyticsChart analytics={analytics} />

        <ApproachChart points={kpis.approaches ?? []} />

        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-border bg-[var(--grokbott-surface-2)] p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[var(--grokbott-accent-sunset)]" />
                  <h2 className="font-display text-lg font-semibold">Contatos</h2>
                </div>
                <p className="mt-1 text-sm text-[var(--grokbott-text-secondary)]">
                  As mesmas conversas do card Conversas atendidas, com link para o ManyTalks.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`/d/${slug}/contatos`}>Ver todos</Link>
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-[var(--grokbott-surface-2)] p-6">
            <h2 className="font-display text-lg font-semibold">Últimos pagamentos</h2>
            <ul className="mt-4 space-y-0">
              {kpis.payments.length ? (
                kpis.payments.slice(0, 8).map((p) => {
                  const paid = /RECEIVED|CONFIRMED|PAID/i.test(p.status ?? "");
                  return (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-3 border-t border-border py-3 first:border-t-0 first:pt-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs text-[var(--grokbott-text-secondary)]">
                          {p.id.slice(0, 12)}…
                        </p>
                        <p
                          className={`mt-1 text-xs ${
                            paid
                              ? "text-[var(--grokbott-success)]"
                              : "text-[var(--grokbott-text-secondary)]"
                          }`}
                        >
                          {p.status ?? "—"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 text-sm font-semibold tabular-nums">
                        {BRL(Number(p.amount ?? 0))}
                        {paid ? <ArrowUpRight className="h-3.5 w-3.5 text-[var(--grokbott-success)]" /> : null}
                      </div>
                    </li>
                  );
                })
              ) : (
                <li className="py-8 text-sm text-[var(--grokbott-text-secondary)]">
                  Nenhuma cobrança registrada ainda.
                </li>
              )}
            </ul>
          </div>
        </section>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-6 text-xs text-[var(--grokbott-text-tertiary)]">
          <span>Powered by ManyTalks Bot</span>
          <span>Dados atualizados a cada visita</span>
        </footer>
      </div>
    </div>
  );
}

function ApproachChart({
  points,
}: {
  points: { day: string; frios: number; provocados: number }[];
}) {
  const max = Math.max(1, ...points.map((p) => p.frios + p.provocados));
  return (
    <section className="mt-6 rounded-2xl border border-border bg-[var(--grokbott-surface-2)] p-6">
      <h2 className="font-display text-lg font-semibold">Abordagens · 14 dias</h2>
      <p className="mt-1 text-sm text-[var(--grokbott-text-secondary)]">
        Barras por dia: Públicos (lista fria) vs inbound (fora da lista).
      </p>
      <div className="mt-3 flex gap-4 text-xs text-[var(--grokbott-text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[var(--grokbott-surface-3)]" />
          Públicos
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[var(--grokbott-accent-sunset)]" />
          Inbound
        </span>
      </div>
      <div className="mt-4 flex h-36 items-end gap-1">
        {points.map((p) => {
          const coldH = Math.round((p.frios / max) * 100);
          const hotH = Math.round((p.provocados / max) * 100);
          const label = p.day.slice(8);
          return (
            <div key={p.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div className="flex h-28 w-full items-end justify-center gap-0.5">
                <div
                  className="w-1/2 rounded-t bg-[var(--grokbott-surface-3)]"
                  style={{ height: `${Math.max(p.frios ? 8 : 0, coldH)}%` }}
                  title={`${p.frios} frios`}
                />
                <div
                  className="w-1/2 rounded-t bg-[var(--grokbott-accent-sunset)]"
                  style={{ height: `${Math.max(p.provocados ? 8 : 0, hotH)}%` }}
                  title={`${p.provocados} provocados`}
                />
              </div>
              <span className="text-[10px] text-[var(--grokbott-text-tertiary)]">{label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  hint,
  accent,
}: {
  icon: typeof MessageSquare;
  label: string;
  value: number;
  hint: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-[var(--grokbott-surface-2)] p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[var(--grokbott-text-secondary)]">{label}</p>
        <Icon
          className={`h-4 w-4 ${accent ? "text-[var(--grokbott-accent-sunset)]" : "text-[var(--grokbott-text-tertiary)]"}`}
        />
      </div>
      <p
        className={`mt-3 font-display text-3xl font-semibold tabular-nums tracking-tight ${
          accent ? "text-[var(--grokbott-accent-sunset)]" : ""
        }`}
      >
        <CountUp value={value} />
      </p>
      <p className="mt-2 text-xs text-[var(--grokbott-text-tertiary)]">{hint}</p>
    </div>
  );
}

function FunnelRow({
  label,
  value,
  max,
  tone,
}: {
  label: string;
  value: number;
  max: number;
  tone: "muted" | "mid" | "hot";
}) {
  const pct = Math.max(8, Math.round((value / max) * 100));
  const barColor =
    tone === "hot"
      ? "var(--grokbott-accent-sunset)"
      : tone === "mid"
        ? "color-mix(in srgb, var(--grokbott-accent-sunset) 55%, var(--grokbott-surface-3))"
        : "var(--grokbott-surface-3)";
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-sm text-[var(--grokbott-text-secondary)]">{label}</span>
        <span className="font-display text-lg font-semibold tabular-nums">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--grokbott-surface-1)]">
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>
    </div>
  );
}

function CountUp({
  value,
  format,
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || value === 0) {
      setN(value);
      return;
    }
    const start = performance.now();
    const dur = 900;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setN(value * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  if (format) return <>{format(n)}</>;
  return <>{Math.round(n).toLocaleString("pt-BR")}</>;
}

