"use client";

import { useCallback, useEffect, useState } from "react";
import { RelayAllowlistModal } from "./relay-allowlist-modal";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { ChatwootListPanel, ChatwootListRow } from "@/components/chatwoot/list";
import { cn } from "@/lib/utils";

type AudienceRow = {
  id: string;
  name: string;
  status: string;
  relay_mode: "exclusive" | "hybrid";
  member_count: number;
  updated_at: string;
};

function continueHref(grokbotId: string, row: AudienceRow): string {
  const base = `/grokbots/${grokbotId}/publicos/${row.id}`;
  if (row.status === "active") return `${base}/ativar`;
  if (row.member_count > 0) return `${base}/contatos`;
  return `${base}/filtros`;
}

export function PublicosIndex({ grokbotId }: { grokbotId: string }) {
  const router = useRouter();
  const [botName, setBotName] = useState("");
  const [rows, setRows] = useState<AudienceRow[]>([]);
  const [activeCount, setActiveCount] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [allowlistOpen, setAllowlistOpen] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/grokbots/${grokbotId}/recovery-campaign`);
    const j = await r.json();
    if (!r.ok) {
      setError(j.error ?? "Falha ao carregar");
      setReady(true);
      return;
    }
    setBotName(String(j.bot_name ?? ""));
    setRows(j.audiences ?? []);
    setActiveCount((j.active_audience_ids as string[])?.length ?? 0);
    setError("");
    setReady(true);
  }, [grokbotId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createAudience() {
    setWorking(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/grokbots/${grokbotId}/recovery-campaign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "new", name: "Novo público" }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha");
      router.push(`/grokbots/${grokbotId}/publicos/${j.campaign_id}/filtros`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha");
    } finally {
      setWorking(false);
    }
  }

  async function pauseAudience(campaignId: string) {
    setWorking(true);
    try {
      const r = await fetch(`/api/admin/grokbots/${grokbotId}/recovery-campaign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pause", campaignId }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-8">
      <PageHeader
        title={`Públicos — ${botName || "…"}`}
        lede={
          activeCount
            ? `${activeCount} público(s) ativo(s). Cada um manda uma lista ao Grok; vários podem rodar em paralelo.`
            : "Monte listas e ligue para o Grok priorizar (ou só atender) esses contatos."
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/grokbots">Voltar</Link>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={working}
              onClick={() => setAllowlistOpen(true)}
            >
              Webhook extra
            </Button>
            <Button size="sm" disabled={working} onClick={() => void createAudience()}>
              Novo público
            </Button>
          </div>
        }
      />

      <RelayAllowlistModal
        grokbotId={grokbotId}
        open={allowlistOpen}
        onOpenChange={setAllowlistOpen}
      />

      {error ? <p className="text-sm text-[var(--grokbott-danger)]">{error}</p> : null}

      <ChatwootListPanel>
        {ready && rows.map((row) => (
          <ChatwootListRow key={row.id}>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-[rgb(var(--slate-12))]">{row.name}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[rgb(var(--slate-11))]">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5",
                    row.status === "active"
                      ? "bg-[rgb(var(--teal-9))]/15 text-[rgb(var(--teal-11))]"
                      : "bg-[rgb(var(--slate-3))]",
                  )}
                >
                  {row.status === "active"
                    ? "Ativo"
                    : row.status === "paused"
                      ? "Pausado"
                      : "Rascunho"}
                </span>
                <span>{row.member_count} contatos</span>
                <span>
                  {row.relay_mode === "hybrid" ? "Lista + inbox" : "Só lista"}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" asChild>
                <Link href={continueHref(grokbotId, row)}>Continuar</Link>
              </Button>
              {row.member_count > 0 && row.status !== "active" ? (
                <Button size="sm" asChild>
                  <Link href={`/grokbots/${grokbotId}/publicos/${row.id}/ativar`}>
                    Ligar ao Grok
                  </Link>
                </Button>
              ) : null}
              {row.status === "active" ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={working}
                  onClick={() => void pauseAudience(row.id)}
                >
                  Pausar
                </Button>
              ) : null}
            </div>
          </ChatwootListRow>
        ))}
        {ready && !rows.length ? (
          <ChatwootListRow>
            <span className="text-[rgb(var(--slate-11))]">
              Nenhum público ainda. Crie o primeiro.
            </span>
          </ChatwootListRow>
        ) : null}
      </ChatwootListPanel>
    </div>
  );
}