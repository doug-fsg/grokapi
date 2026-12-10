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
  const { weekly, summary, quality, definitions } = analytics;

  const { maxBar, maxRevenue, points } = useMemo(() => {
    const maxBar = Math.max(1, ...weekly.map((w) => Math.max(w.attended, w.paid)));
    const maxRevenue = Math.max(1, ...weekly.map((w) => w.revenue));
    const w = 640;
    const h = 220;
    const pad = { l: 8, r: 8, t: 12, b: 28 };
    const innerW = w - pad.l - pad.r;
    const innerH = h - pad.t - pad.b;
    const step = innerW / Math.max(weekly.length, 1);

    const points = weekly.map((row, i) => {
      const x = pad.l + i * step + step / 2;
      const attendedH = (row.attended / maxBar) * innerH;
      const paidH = (row.paid / maxBar) * innerH;
      const revY = pad.t + innerH - (row.revenue / maxRevenue) * innerH;
      return { ...row, x, attendedH, paidH, revY, step };
    });
    return { maxBar, maxRevenue, points, w, h, pad, innerH };
  }, [weekly]);

  const hasData = weekly.some((w) => w.attended > 0 || w.paid > 0 || w.revenue > 0);

  return (
    <section className="mt-6 rounded-2xl border border-border bg-[var(--grokbott-surface-2)] p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold">Resultado confiável · 12 semanas</h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--grokbott-text-secondary)]">
            Atendidas vs pagas por semana (primeiro evento de cada conversa). Receita = pagamentos
            confirmados na semana, sem duplicar o mesmo pagamento.
          </p>
        </div>
        <div className="text-right text-sm tabular-nums">
          <p className="text-[var(--grokbott-text-secondary)]">
            Conversão atendida → paga{" "}
            <strong className="text-[var(--grokbott-text-primary)]">
              {summary.conversionPercent != null ? `${summary.conversionPercent}%` : "—"}
            </strong>
          </p>
          <p className="mt-1 text-xs text-[var(--grokbott-text-tertiary)]">
            n={summary.attended} atendidas · {summary.paidConversations} pagas
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-xs text-[var(--grokbott-text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--grokbott-surface-3)]" />
          1ª atendida na semana
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--grokbott-accent-sunset)]" />
          1º pagamento na semana
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0 w-4 border-t-2 border-dashed border-[var(--grokbott-success)]" />
          Receita na semana
        </span>
      </div>

      {!hasData ? (
        <p className="mt-8 text-sm text-[var(--grokbott-text-secondary)]">
          Ainda não há dados suficientes. Os números aparecem assim que a IA atender e houver
          pagamentos confirmados.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <svg
            viewBox="0 0 640 220"
            className="w-full min-w-[320px] max-w-3xl"
            role="img"
            aria-label="Gráfico semanal de conversas atendidas, pagas e receita"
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
          Como estes números são calculados
        </summary>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[var(--grokbott-text-secondary)]">
          <li>{definitions.attendedConversation}</li>
          <li>{definitions.paidConversation}</li>
          <li>{definitions.revenue}</li>
          <li>{definitions.weeklyAttended}</li>
          <li>{definitions.weeklyPaid}</li>
          <li>{definitions.weeklyRevenue}</li>
        </ul>
        {(quality.orphanPaidPayments > 0 || quality.paymentsMissingConversation > 0) && (
          <p className="mt-3 text-xs text-[var(--grokbott-accent-sunset)]">
            Atenção: {quality.orphanPaidPayments} pagamento(s) confirmado(s) sem conversa vinculada
            {quality.paymentsMissingConversation > 0
              ? `; ${quality.paymentsMissingConversation} evento(s) de cobrança sem conversation_id.`
              : "."}
          </p>
        )}
        <p className="mt-3 text-xs text-[var(--grokbott-text-tertiary)]">
          Última atualização: {new Date(analytics.computedAt).toLocaleString("pt-BR")}. Não inclui
          projeções comerciais — apenas eventos registrados neste painel.
        </p>
      </details>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <MiniStat label="Receita confirmada" value={BRL(summary.revenue)} />
        <MiniStat label="Ticket médio (por conversa paga)" value={BRL(summary.ticketMedio)} />
        <MiniStat
          label="Atendidas com cobrança"
          value={`${summary.withCharge} / ${summary.attended}`}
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