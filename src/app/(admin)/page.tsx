"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { ChatwootListPanel, ChatwootListRow } from "@/components/chatwoot/list";

type Overview = {
  grokbots: { id: string; name: string; enabled: boolean; lastError: string | null }[];
  errors24h: { id: string; name: string; lastError: string | null }[];
  publications: { grokbotId: string; version: number; publishedAt: string }[];
};

export default function OverviewPage() {
  const [data, setData] = useState<Overview | null>(null);
  useEffect(() => {
    fetch("/api/admin/overview")
      .then((r) => r.json())
      .then(setData);
  }, []);

  const bots = data?.grokbots ?? [];
  const active = bots.filter((b) => b.enabled).length;

  return (
    <div className="p-4 md:p-8">
      <PageHeader
        title="Visão geral"
        lede="Bots nesta instalação, falhas das últimas 24h e manifestos publicados."
      />
      <section className="mb-6 grid overflow-hidden rounded-xl border border-[rgb(var(--border-weak))] bg-[rgb(var(--card-color))] shadow-sm sm:grid-cols-3">
        <Metric label="ManyTalks Bots" value={data ? String(bots.length) : "—"} hint={`${active} ativos`} />
        <Metric
          label="Erros em 24h"
          value={data ? String(data.errors24h.length) : "—"}
          tone={data && data.errors24h.length > 0 ? "danger" : "default"}
        />
        <Metric label="Publicações" value={data ? String(data.publications.length) : "—"} />
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <ChatwootListPanel title="Contas">
          {bots.map((b) => (
            <ChatwootListRow key={b.id} onClick={() => window.location.assign(`/grokbots/${b.id}`)}>
              <span className="min-w-0 flex-1 truncate font-medium text-[rgb(var(--slate-12))]">
                {b.name}
              </span>
              <span
                className={
                  b.enabled
                    ? "text-xs font-medium text-[rgb(var(--teal-11))]"
                    : "text-xs text-[rgb(var(--slate-11))]"
                }
              >
                {b.enabled ? "Ativo" : "Pausado"}
              </span>
            </ChatwootListRow>
          ))}
          {data && !bots.length ? (
            <ChatwootListRow>
              <span className="text-[rgb(var(--slate-11))]">
                Nenhum ManyTalks Bot ainda.{" "}
                <Link href="/grokbots/new" className="text-[rgb(var(--blue-11))] hover:underline">
                  Criar o primeiro
                </Link>
              </span>
            </ChatwootListRow>
          ) : null}
        </ChatwootListPanel>
        <ChatwootListPanel title="Falhas recentes">
          {(data?.errors24h ?? []).map((b) => (
            <ChatwootListRow key={b.id}>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/grokbots/${b.id}`}
                  className="font-medium text-[rgb(var(--slate-12))] hover:text-[rgb(var(--blue-11))]"
                >
                  {b.name}
                </Link>
                {b.lastError ? (
                  <p className="mt-0.5 text-xs text-[rgb(var(--ruby-11))]">{b.lastError}</p>
                ) : null}
              </div>
            </ChatwootListRow>
          ))}
          {data && !data.errors24h.length ? (
            <ChatwootListRow>
              <span className="text-[rgb(var(--slate-11))]">Nenhuma falha nas últimas 24 horas.</span>
            </ChatwootListRow>
          ) : null}
        </ChatwootListPanel>
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "danger";
}) {
  return (
    <div className="border-b border-[rgb(var(--border-weak))] px-5 py-5 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0">
      <div className="text-xs font-medium text-[rgb(var(--slate-11))]">{label}</div>
      <div
        className={`mt-2 text-3xl font-semibold tabular-nums tracking-tight text-[rgb(var(--slate-12))] ${
          tone === "danger" ? "text-[rgb(var(--ruby-11))]" : ""
        }`}
      >
        {value}
      </div>
      {hint ? <div className="mt-1 text-xs text-[rgb(var(--slate-11))]">{hint}</div> : null}
    </div>
  );
}