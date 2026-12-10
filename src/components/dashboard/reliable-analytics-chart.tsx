"use client";

import { useId, useMemo } from "react";
import type { ReliableDashboardAnalytics } from "@/lib/dashboard/analytics/load";

const BRL = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function weekLabel(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

export function ReliableAnalyticsChart({
  analytics,
}: {
  analytics: ReliableDashboardAnalytics;
}) {
  const clipId = useId();
  const { weekly, summary, quality } = analytics;

  const points = useMemo(() => {
    const maxBar = Math.max(1, ...weekly.map((w) => Math.max(w.attended, w.paid)));
    const maxRevenue = Math.max(1, ...weekly.map((w) => w.revenue));
    const w = 640;
    const h = 220;
    const pad = { l: 8, r: 8, t: 12, b: 28 };
    const innerW = w - pad.l - pad.r;
    const innerH = h - pad.t - pad.b;
    const step = innerW / Math.max(weekly.length, 1);

    return weekly.map((row, i) => {
      const x = pad.l + i * step + step / 2;
      const attendedH = (row.attended / maxBar) * innerH;
      const paidH = (row.paid / maxBar) * innerH;
      const revY = pad.t + innerH - (row.revenue / maxRevenue) * innerH;
      return { ...row, x, attendedH, paidH, revY, step };
    });
  }, [weekly]);

  const hasData = weekly.some((w) => w.attended > 0 || w.paid > 0 || w.revenue > 0);

  return (
    <section className="mt-6 rounded-2xl border border-border bg-[var(--grokbott-surface-2)] p-6">
      <div>
        <h2 className="font-display text-lg font-semibold">Últimas 12 semanas</h2>
        <p className="mt-1 text-sm text-[var(--grokbott-text-secondary)]">
          Atendimentos, pagamentos e receita confirmada, semana a semana.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-xs text-[var(--grokbott-text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--grokbott-surface-3)]" />
          Atendidas
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--grokbott-accent-sunset)]" />
          Pagas
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0 w-4 border-t-2 border-dashed border-[var(--grokbott-success)]" />
          Receita
        </span>
      </div>

      {!hasData ? (
        <p className="mt-8 text-sm text-[var(--grokbott-text-secondary)]">
          Os dados aparecem aqui conforme a IA atende e os pagamentos são confirmados.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <svg
            viewBox="0 0 640 220"
            className="w-full min-w-[320px] max-w-3xl"
            role="img"
            aria-label="Gráfico semanal de atendimentos, pagamentos e receita"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x="0" y="0" width="640" height="220" />
              </clipPath>
            </defs>
            <g clipPath={`url(#${clipId})`}>
              {points.map((p) => {
                const barW = Math.min(14, p.step * 0.22);
                const baseY = 192;
                return (
                  <g key={p.weekStart}>
                    <rect
                      x={p.x - barW - 2}
                      y={baseY - p.attendedH}
                      width={barW}
                      height={p.attendedH}
                      rx={2}
                      fill="var(--grokbott-surface-3)"
                    />
                    <rect
                      x={p.x + 2}
                      y={baseY - p.paidH}
                      width={barW}
                      height={p.paidH}
                      rx={2}
                      fill="var(--grokbott-accent-sunset)"
                    />
                    {p.revenue > 0 ? (
                      <circle
                        cx={p.x}
                        cy={p.revY}
                        r={4}
                        fill="var(--grokbott-success)"
                      />
                    ) : null}
                    <text
                      x={p.x}
                      y={210}
                      textAnchor="middle"
                      fontSize={9}
                      fill="var(--grokbott-text-tertiary)"
                    >
                      {weekLabel(p.weekStart)}
                    </text>
                  </g>
                );
              })}
              <polyline
                fill="none"
                stroke="var(--grokbott-success)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                points={points
                  .filter((p) => p.revenue > 0)
                  .map((p) => `${p.x},${p.revY}`)
                  .join(" ")}
              />
            </g>
          </svg>
        </div>
      )}

      <details className="mt-6 rounded-xl border border-border bg-[var(--grokbott-surface-1)] p-4 text-sm">
        <summary className="cursor-pointer font-medium text-[var(--grokbott-text-primary)]">
          Como contamos
        </summary>
        <p className="mt-3 leading-relaxed text-[var(--grokbott-text-secondary)]">
          Cada conversa entra na semana em que a IA respondeu pela primeira vez. O pagamento conta
          quando está confirmado no painel, uma vez por cobrança. A receita é a soma desses valores,
          sem repetir o mesmo pagamento.
        </p>
        {(quality.orphanPaidPayments > 0 || quality.paymentsMissingConversation > 0) && (
          <p className="mt-3 text-xs text-[var(--grokbott-accent-sunset)]">
            Alguns registros de pagamento ainda não estão ligados a uma conversa. Isso pode alterar
            levemente o total até ser corrigido.
          </p>
        )}
      </details>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <MiniStat label="Receita confirmada" value={BRL(summary.revenue)} />
        <MiniStat label="Ticket médio" value={BRL(summary.ticketMedio)} />
        <MiniStat
          label="Atendidas com cobrança"
          value={`${summary.withCharge} de ${summary.attended}`}
        />
      </div>
    </section>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-xs text-[var(--grokbott-text-tertiary)]">{label}</p>
      <p className="mt-1 font-display text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}