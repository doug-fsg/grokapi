"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  MessageSquare,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand/brand-mark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { DASH } from "@/components/dashboard/dashboard-theme";
import { DashPanel } from "@/components/dashboard/dashboard-panels";
import { useChartFocus } from "@/components/dashboard/chart-interaction";
import { DashReveal } from "@/components/dashboard/dash-scroll-reveal";
import { DashboardMonthNav } from "@/components/dashboard/dashboard-month-nav";
import { DashboardSectionNav } from "@/components/dashboard/dashboard-section-nav";
import { ReliableAnalyticsChart } from "@/components/dashboard/reliable-analytics-chart";
import type { ReliableDashboardAnalytics } from "@/lib/dashboard/analytics/load";
import type { DashboardMonthNav as DashboardMonthNavType } from "@/lib/dashboard/resolve-month";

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
  period,
}: {
  slug: string;
  name: string;
  kpis: Kpis;
  analytics: ReliableDashboardAnalytics;
  period: DashboardMonthNavType;
}) {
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
            <span className="text-xs text-[var(--grokbott-text-tertiary)]">
              Atualizado a cada visita
            </span>
            <ThemeToggle />
          </div>
        </header>

        <div className="mt-6">
          <DashboardSectionNav />
        </div>

        <div className="mt-6">
          <DashboardMonthNav slug={slug} period={period} />
        </div>

        <section
          id="resumo"
          className="mt-8 scroll-mt-28 grid gap-6 lg:grid-cols-[1.35fr_0.65fr] lg:items-start"
        >
          <DashReveal>
            <div>
              <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{name}</h1>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-[var(--grokbott-text-secondary)]">
                Resultados do assistente: atendimentos, interesse e o que já entrou no caixa.
              </p>
            </div>
          </DashReveal>
          <DashReveal delay={90}>
            <div className="dash-hero-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--grokbott-text-secondary)]">
                Recebido no mês
              </p>
              <p className="mt-2 font-display text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
                <CountUp value={kpis.paidAmount} format={BRL} />
              </p>
              <p className="mt-3 text-sm text-[var(--grokbott-text-secondary)]">
                Ticket médio{" "}
                <strong className="text-[var(--grokbott-text-primary)]">{BRL(kpis.ticketMedio)}</strong>
              </p>
            </div>
          </DashReveal>
        </section>

        <section className="mt-8 grid gap-3 sm:grid-cols-3">
          <DashReveal delay={0}>
            <Metric
              icon={MessageSquare}
              label="Mensagens enviadas"
              value={kpis.messagesHandled}
              hint="Total de respostas (pode repetir na mesma conversa)"
            />
          </DashReveal>
          <DashReveal delay={80}>
            <Metric
              icon={MessageSquare}
              label="Conversas atendidas"
              value={interested}
              hint={`${cold} reativações · ${provoked} espontâneas`}
              hintTitle={`${DASH.reactivation.hint} ${DASH.spontaneous.hint}`}
            />
          </DashReveal>
          <DashReveal delay={160}>
            <Metric
              icon={Wallet}
              label="Pagamentos confirmados"
              value={kpis.paidCount}
              hint="Status recebido ou pago"
            />
          </DashReveal>
        </section>

        <section id="funil" className="mt-8 scroll-mt-28 grid gap-6 lg:grid-cols-5">
          <DashReveal className="lg:col-span-3">
          <DashPanel className="p-6">
            <h2 className="font-display text-lg font-semibold">Funil</h2>
            <p className="mt-1 text-sm text-[var(--grokbott-text-secondary)]">
              {interested} conversas: {cold} reativações e {provoked} espontâneas.
            </p>
            <div className="mt-6 space-y-5">
              <FunnelRow
                label={DASH.reactivation.label}
                hint={DASH.reactivation.hint}
                value={cold}
                max={maxFunnel}
                barColor={DASH.reactivation.color}
              />
              <FunnelRow
                label={DASH.spontaneous.label}
                hint={DASH.spontaneous.hint}
                value={provoked}
                max={maxFunnel}
                barColor={DASH.spontaneous.color}
              />
              {kanban > 0 ? (
                <FunnelRow
                  label="Movimentos no kanban"
                  hint="Mudanças de estágio no CRM."
                  value={kanban}
                  max={maxFunnel}
                  barColor="var(--grokbott-surface-3)"
                />
              ) : null}
              <FunnelRow
                label={DASH.paid.label}
                hint={DASH.paid.hint}
                value={kpis.paidCount}
                max={maxFunnel}
                barColor={DASH.paid.color}
              />
            </div>
          </DashPanel>
          </DashReveal>

          <DashReveal className="lg:col-span-2" delay={100}>
          <DashPanel className="p-6">
            <h2 className="font-display text-lg font-semibold">Resumo</h2>
            <p className="mt-4 text-sm leading-7 text-[var(--grokbott-text-secondary)]">
              {kpis.messagesHandled === 0 && kpis.paidCount === 0 ? (
                <>Assim que houver atividade, os números aparecem aqui.</>
              ) : (
                <>
                  <strong className="text-[var(--grokbott-text-primary)]">
                    {kpis.messagesHandled}
                  </strong>{" "}
                  mensagens em{" "}
                  <strong className="text-[var(--grokbott-text-primary)]">{interested}</strong>{" "}
                  conversas ({cold} reativações, {provoked} espontâneas).{" "}
                  <strong className="text-[var(--grokbott-text-primary)]">{kpis.paidCount}</strong>{" "}
                  pagamentos confirmados,{" "}
                  <strong className="text-[var(--grokbott-text-primary)]">
                    {BRL(kpis.paidAmount)}
                  </strong>{" "}
                  no total.
                </>
              )}
            </p>
            <div className="mt-6 rounded-lg border border-border bg-[var(--grokbott-surface-1)] p-4">
              <p className="text-xs text-[var(--grokbott-text-tertiary)]">Ticket médio</p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums">
                {BRL(kpis.ticketMedio)}
              </p>
            </div>
          </DashPanel>
          </DashReveal>
        </section>

        <section id="graficos" className="mt-8 scroll-mt-28 space-y-6">
          <DashReveal>
            <ReliableAnalyticsChart analytics={analytics} />
          </DashReveal>
          <DashReveal delay={120}>
            <ApproachChart points={kpis.approaches ?? []} periodLabel={period.label} />
          </DashReveal>
        </section>

        <section id="contatos" className="mt-6 scroll-mt-28 grid gap-6 lg:grid-cols-2">
          <DashReveal>
          <DashPanel className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[var(--grokbott-text-tertiary)]" />
                  <h2 className="font-display text-lg font-semibold">Contatos</h2>
                </div>
                <p className="mt-1 text-sm text-[var(--grokbott-text-secondary)]">
                  Conversas atendidas, com link para o ManyTalks.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`/d/${slug}/contatos`}>Ver todos</Link>
              </Button>
            </div>
          </DashPanel>
          </DashReveal>

          <DashReveal delay={100}>
          <DashPanel className="p-6">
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
                        {paid ? (
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--grokbott-success)]" />
                        ) : null}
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
          </DashPanel>
          </DashReveal>
        </section>

        <DashReveal>
          <footer className="mt-12 border-t border-border pt-6 text-xs text-[var(--grokbott-text-tertiary)]">
            ManyTalks Bot
          </footer>
        </DashReveal>
      </div>
    </div>
  );
}

function ApproachChart({
  points,
  periodLabel,
}: {
  points: { day: string; frios: number; provocados: number }[];
  periodLabel: string;
}) {
  const max = Math.max(1, ...points.map((p) => Math.max(p.frios, p.provocados)));
  const react = DASH.reactivation;
  const spont = DASH.spontaneous;
  const chart = useChartFocus<string>(["reactivation", "spontaneous"]);
  const selected = points.find((p) => p.day === chart.selectedKey) ?? null;

  return (
    <DashPanel className="mt-6 p-6">
      <h2 className="font-display text-lg font-semibold">Reativações e espontâneas</h2>
      <p className="mt-1 text-sm text-[var(--grokbott-text-secondary)]">
        Origem das conversas em {periodLabel.toLowerCase()}. Clique no dia ou na legenda.
      </p>
      <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--grokbott-text-secondary)]">
        <button
          type="button"
          className="dash-chart-legend inline-flex items-center gap-1.5"
          aria-pressed={chart.activeSeries.has("reactivation")}
          title={react.hint}
          onClick={() => chart.toggleSeries("reactivation")}
        >
          <span className="h-2 w-2 rounded-full" style={{ background: react.color }} />
          {react.label}
        </button>
        <button
          type="button"
          className="dash-chart-legend inline-flex items-center gap-1.5"
          aria-pressed={chart.activeSeries.has("spontaneous")}
          title={spont.hint}
          onClick={() => chart.toggleSeries("spontaneous")}
        >
          <span className="h-2 w-2 rounded-full" style={{ background: spont.color }} />
          {spont.label}
        </button>
      </div>
      <div className="mt-4 overflow-x-auto pb-1">
        <div className="flex h-36 min-w-[640px] items-end gap-px sm:gap-0.5">
        {points.map((p) => {
          const coldH = Math.round((p.frios / max) * 100);
          const hotH = Math.round((p.provocados / max) * 100);
          const label = p.day.slice(8);
          const d = Number(label);
          const showLabel = d === 1 || d % 5 === 0;
          const isSelected = chart.selectedKey === p.day;
          const isFocus = chart.focusKey === p.day;
          return (
            <button
              key={p.day}
              type="button"
              className="dash-chart-week flex w-5 shrink-0 flex-col items-center gap-1 sm:w-6"
              aria-pressed={isSelected}
              title={`Dia ${label}: ${p.frios} reativações, ${p.provocados} espontâneas`}
              onClick={() => chart.setSelectedKey(isSelected ? null : p.day)}
              onMouseEnter={() => chart.setHoverKey(p.day)}
              onMouseLeave={() => chart.setHoverKey(null)}
            >
              <div className="flex h-28 w-full max-w-[2.75rem] items-end justify-center gap-0.5">
                <div
                  className="dash-chart-bar"
                  style={{
                    height: `${Math.max(p.frios ? 6 : 0, coldH)}%`,
                    background: react.color,
                    opacity: chart.seriesOpacity("reactivation"),
                  }}
                />
                <div
                  className="dash-chart-bar"
                  style={{
                    height: `${Math.max(p.provocados ? 6 : 0, hotH)}%`,
                    background: spont.color,
                    opacity: chart.seriesOpacity("spontaneous"),
                  }}
                />
              </div>
              <span
                className={`text-[9px] tabular-nums ${
                  isSelected || isFocus
                    ? "font-medium text-[var(--grokbott-text-primary)]"
                    : showLabel
                      ? "text-[var(--grokbott-text-tertiary)]"
                      : "text-transparent"
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
        </div>
      </div>
      {selected ? (
        <div
          className="mt-4 rounded-lg border border-border bg-[var(--grokbott-surface-1)] p-4 text-sm animate-in fade-in duration-200"
          role="status"
        >
          <p className="font-medium text-[var(--grokbott-text-primary)]">Dia {selected.day.slice(8)}</p>
          <p className="mt-2 text-sm text-[var(--grokbott-text-secondary)]">
            <span style={{ color: react.color }}>{selected.frios}</span> {react.label.toLowerCase()}{" "}
            · <span style={{ color: spont.color }}>{selected.provocados}</span>{" "}
            {spont.label.toLowerCase()}
          </p>
        </div>
      ) : null}
    </DashPanel>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  hint,
  hintTitle,
}: {
  icon: typeof MessageSquare;
  label: string;
  value: number;
  hint: string;
  hintTitle?: string;
}) {
  return (
    <DashPanel className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[var(--grokbott-text-secondary)]">{label}</p>
        <Icon className="h-4 w-4 text-[var(--grokbott-text-tertiary)]" aria-hidden />
      </div>
      <p className="mt-3 font-display text-3xl font-semibold tabular-nums tracking-tight">
        <CountUp value={value} />
      </p>
      <p className="mt-2 text-xs text-[var(--grokbott-text-tertiary)]" title={hintTitle}>
        {hint}
      </p>
    </DashPanel>
  );
}

function FunnelRow({
  label,
  hint,
  value,
  max,
  barColor,
}: {
  label: string;
  hint?: string;
  value: number;
  max: number;
  barColor: string;
}) {
  const pct = Math.max(value > 0 ? 8 : 0, Math.round((value / max) * 100));
  const showDot = barColor !== "var(--grokbott-surface-3)";
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span
          className="inline-flex cursor-help items-center gap-2 text-sm text-[var(--grokbott-text-secondary)]"
          title={hint}
        >
          {showDot ? (
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: barColor }} />
          ) : null}
          {label}
        </span>
        <span className="font-display text-lg font-semibold tabular-nums text-[var(--grokbott-text-primary)]">
          {value}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--grokbott-surface-1)]">
        <div
          className="dash-funnel-fill h-full rounded-full"
          style={
            {
              background: barColor,
              "--dash-funnel-pct": `${pct}%`,
            } as CSSProperties
          }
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