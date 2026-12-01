"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { PatternScanModal } from "@/components/admin/pattern-scan-modal";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import { Button } from "@/components/ui/button";
import { ChatwootListPanel, ChatwootListRow } from "@/components/chatwoot/list";
import {
  formatProgressShort,
  type ScanProgress,
} from "@/lib/patterns/progress";

type PlaybookStatus = {
  status: string;
  sentAt: string | null;
  error: string | null;
  progress?: ScanProgress | null;
} | null;

type RecoveryStatus = {
  status: string;
  scan_status: string | null;
  member_count: number;
  proactive_sent: number;
} | null;

type Bot = {
  id: string;
  name: string;
  enabled: boolean;
  lastError: string | null;
  lastHealthAt: string | null;
  manytalksAccountId: number;
  playbook?: PlaybookStatus;
  recovery?: RecoveryStatus;
};

function playbookButtonLabel(pb: PlaybookStatus): string {
  if (!pb) return "Playbook";
  if (pb.status === "pending" || pb.status === "running") {
    return pb.progress ? formatProgressShort(pb.progress) : "Analisando…";
  }
  if (pb.status === "error") return "Playbook com erro";
  if (pb.status === "cancelled") return "Playbook";
  return "Playbook";
}

function isPlaybookBusy(pb: PlaybookStatus): boolean {
  return pb?.status === "pending" || pb?.status === "running";
}

export default function GrokBotsPage() {
  const router = useRouter();
  const [bots, setBots] = useState<Bot[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [patternsBot, setPatternsBot] = useState<Bot | null>(null);
  const [deleteBot, setDeleteBot] = useState<Bot | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    const j = await fetch("/api/admin/grokbots").then((r) => r.json());
    setBots(j.grokbots ?? []);
    setReady(true);
  }

  useEffect(() => {
    void load();
  }, []);

  const anyAnalyzing = bots.some((b) => isPlaybookBusy(b.playbook ?? null));
  const anyRecoveryScan = bots.some(
    (b) => b.recovery?.scan_status === "pending" || b.recovery?.scan_status === "running",
  );

  useEffect(() => {
    if (!anyAnalyzing && !anyRecoveryScan) return;
    const t = setInterval(() => void load(), 1500);
    return () => clearInterval(t);
  }, [anyAnalyzing, anyRecoveryScan]);

  async function confirmDelete() {
    if (!deleteBot) return;
    setDeleting(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/grokbots/${deleteBot.id}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Falha ao excluir");
      setDeleteBot(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao excluir");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6 p-4 md:p-8">
      <PageHeader
        title="Bots"
        lede="Um bot por account ManyTalks — mesmo padrão de lista do painel."
        action={
          <Button asChild>
            <Link href="/grokbots/new">Adicionar bot</Link>
          </Button>
        }
      />
      {error ? <p className="text-sm text-[var(--grokbott-danger)]">{error}</p> : null}
      {anyAnalyzing ? (
        <p className="text-sm text-[var(--grokbott-text-secondary)]">
          Playbook em segundo plano — o botão mostra % e etapa (minutos, não horas: amostra
          limitada).
        </p>
      ) : null}
      <ChatwootListPanel>
        {bots.map((b) => {
          const pb = b.playbook ?? null;
          const busy = isPlaybookBusy(pb);
          return (
            <ChatwootListRow key={b.id}>
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => router.push(`/grokbots/${b.id}`)}
              >
                <div className="flex items-center gap-2 font-medium text-[rgb(var(--slate-12))]">
                  <span
                    className={
                      b.enabled
                        ? "inline-block h-2 w-2 rounded-full bg-[rgb(var(--teal-9))]"
                        : "inline-block h-2 w-2 rounded-full bg-[rgb(var(--amber-9))]"
                    }
                  />
                  {b.name}
                </div>
                <div className="mt-0.5 text-xs text-[rgb(var(--slate-11))]">
                  Account {b.manytalksAccountId}
                  {b.lastError ? (
                    <span className="text-[rgb(var(--ruby-11))]"> · {b.lastError}</span>
                  ) : null}
                </div>
              </button>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" asChild>
                  <Link href={`/grokbots/${b.id}/publicos`}>
                    {b.recovery?.status === "active"
                      ? `Públicos (${b.recovery.member_count})`
                      : "Públicos"}
                  </Link>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-busy={busy}
                  onClick={() => setPatternsBot(b)}
                >
                  {playbookButtonLabel(pb)}
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link href={`/grokbots/${b.id}`}>Abrir</Link>
                </Button>
                <Button size="sm" variant="danger" onClick={() => setDeleteBot(b)}>
                  Excluir
                </Button>
              </div>
            </ChatwootListRow>
          );
        })}
        {ready && !bots.length ? (
          <ChatwootListRow>
            <span className="text-[rgb(var(--slate-11))]">Nenhum ManyTalks Bot nesta instalação.</span>
          </ChatwootListRow>
        ) : null}
      </ChatwootListPanel>

      {patternsBot ? (
        <PatternScanModal
          open={Boolean(patternsBot)}
          onOpenChange={(open) => {
            if (!open) {
              setPatternsBot(null);
              void load();
            }
          }}
          grokbotId={patternsBot.id}
          botName={patternsBot.name}
        />
      ) : null}

      <ConfirmModal
        open={Boolean(deleteBot)}
        onOpenChange={(open) => {
          if (!open) setDeleteBot(null);
        }}
        title={deleteBot ? `Excluir ${deleteBot.name}?` : "Excluir"}
        description={
          deleteBot
            ? `Account ${deleteBot.manytalksAccountId}. Não dá para desfazer.`
            : ""
        }
        confirmLabel="Excluir"
        danger
        busy={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
