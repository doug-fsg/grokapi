"use client";

import { useMemo } from "react";
import { DASH } from "@/components/dashboard/dashboard-theme";
import { DashPanel } from "@/components/dashboard/dashboard-panels";
import { useChartFocus } from "@/components/dashboard/chart-interaction";
import type { ReliableDashboardAnalytics } from "@/lib/dashboard/analytics/load";

const BRL = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

const SERIES = {
  attended: { id: "attended", label: "Atendidas", color: DASH.attended.color, hint: DASH.attended.hint },
  paid: { id: "paid", label: "Pagas", color: DASH.paid.color, hint: DASH.paid.hint },
  revenue: { id: "revenue", label: "Receita", color: DASH.paid.color, hint: "Valor confirmado no dia." },
} as const;

function dayShort(day: string) {
  return day.slice(8);
}

function dayLongLabel(day: string) {
  const d = new Date(`${day}T12:00:00.000Z`);
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
}

export function ReliableAnalyticsChart({
  analytics,
}: {
  analytics: ReliableDashboardAnalytics;
}) {
  const { timeline, summary, quality, period } = analytics;
  const chart = useChartFocus<string>(["attended", "paid", "revenue"]);

  const maxBar = useMemo(
    () => Math.max(1, ...timeline.map((w) => Math.max(w.attended, w.paid))),
    [timeline],
  );

  const hasData = timeline.some((w) => w.attended > 0 || w.paid > 0 || w.revenue > 0);
  const selected = timeline.find((w) => w.day === chart.selectedKey) ?? null;

  return (
    <DashPanel className="p-6">
      <h2 className="font-display text-lg font-semibold">Atendimento e pagamentos</h2>
      <p className="mt-1 text-sm text-[var(--grokbott-text-secondary)]">
        Dia a dia em {period.label.toLowerCase()}. Clique em um dia ou na legenda.
      </p>

      <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--grokbott-text-secondary)]">
        {(Object.values(SERIES) as (typeof SERIES)[keyof typeof SERIES][]).map((s) => (
          <button
            key={s.id}
            type="button"
            className="dash-chart-legend inline-flex items-center gap-1.5"
            aria-pressed={chart.activeSeries.has(s.id)}
            title={s.hint}
            onClick={() => chart.toggleSeries(s.id)}
          >
            {s.id === "revenue" ? (
              <span className="h-0 w-3 border-t border-dashed" style={{ borderColor: s.color }} />
            ) : (
              <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
            )}
            {s.label}
          </button>
        ))}
      </div>

      {!hasData ? (
        <p className="mt-8 text-sm text-[var(--grokbott-text-secondary)]">
          Nada registrado neste mês ainda.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto pb-1">
          <div className="flex h-40 min-w-[640px] items-end gap-px sm:gap-0.5">
            {timeline.map((row) => {
              const attendedPct = Math.round((row.attended / maxBar) * 100);
              const paidPct = Math.round((row.paid / maxBar) * 100);
              const isSelected = chart.selectedKey === row.day;
              const isFocus = chart.focusKey === row.day;
              const d = Number(dayShort(row.day));
              const showLabel = d === 1 || d % 5 === 0;
              return (
                <button
                  key={row.day}
                  type="button"
                  className="dash-chart-week flex w-5 shrink-0 flex-col items-center gap-1 sm:w-6"
                  aria-pressed={isSelected}
                  title={dayLongLabel(row.day)}
                  onClick={() => chart.setSelectedKey(isSelected ? null : row.day)}
                  onMouseEnter={() => chart.setHoverKey(row.day)}
                  onMouseLeave={() => chart.setHoverKey(null)}
                >
                  <div className="flex h-32 w-full items-end justify-center gap-px">
                    <div
                      className="dash-chart-bar"
                      style={{
                        height: `${Math.max(row.attended ? 6 : 0, attendedPct)}%`,
                        background: SERIES.attended.color,
                        opacity: chart.seriesOpacity("attended"),
                      }}
                    />
                    <div
                      className="dash-chart-bar"
                      style={{
                        height: `${Math.max(row.paid ? 6 : 0, paidPct)}%`,
                        background: SERIES.paid.color,
                        opacity: chart.seriesOpacity("paid"),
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
                    {dayShort(row.day)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selected ? (
        <div
          className="mt-4 rounded-lg border border-border bg-[var(--grokbott-surface-1)] p-4 text-sm animate-in fade-in duration-200"
          role="status"
        >
          <p className="font-medium text-[var(--grokbott-text-primary)]">{dayLongLabel(selected.day)}</p>
          <dl className="mt-3 grid gap-2 sm:grid-cols-3">
            <Stat label="Atendidas" value={String(selected.attended)} color={SERIES.attended.color} />
            <Stat label="Pagas" value={String(selected.paid)} color={SERIES.paid.color} />
            <Stat label="Receita" value={BRL(selected.revenue)} color={SERIES.revenue.color} />
          </dl>
        </div>
      ) : null}

      <details className="mt-6 rounded-lg border border-border bg-[var(--grokbott-surface-1)] p-4 text-sm">
        <summary className="cursor-pointer font-medium text-[var(--grokbott-text-primary)]">
          Como contamos
        </summary>
        <p className="mt-3 leading-relaxed text-[var(--grokbott-text-secondary)]">
          Conversa conta no dia da primeira resposta do assistente naquele mês. Pagamento conta na
          data em que foi confirmado.
        </p>
        {(quality.orphanPaidPayments > 0 || quality.paymentsMissingConversation > 0) && (
          <p className="mt-3 text-xs text-[var(--grokbott-text-secondary)]">
            Alguns pagamentos ainda não estão ligados a uma conversa.
          </p>
        )}
      </details>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <MiniStat label="Receita no mês" value={BRL(summary.revenue)} />
        <MiniStat label="Ticket médio" value={BRL(summary.ticketMedio)} />
        <MiniStat
          label="Atendidas com cobrança"
          value={`${summary.withCharge} de ${summary.attended}`}
        />
      </div>
    </DashPanel>
  );
}

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-[var(--grokbott-text-tertiary)]">
        <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
        {label}
      </dt>
      <dd className="mt-1 font-display text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-[var(--grokbott-surface-1)] px-3 py-2">
      <p className="text-xs text-[var(--grokbott-text-tertiary)]">{label}</p>
      <p className="mt-1 font-display text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}