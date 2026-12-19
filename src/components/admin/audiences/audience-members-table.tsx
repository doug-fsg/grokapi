"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AudienceScanStatus } from "./audience-scan-status";
import { AudienceMembersPagination } from "./audience-members-pagination";
import { useAudienceScanResultBanner } from "./use-audience-scan-result-banner";
import { useAudienceCampaign } from "./audience-campaign-context";
import { useAudiencePageActions } from "./audience-action-bar";

export function AudienceMembersTable() {
  const {
    grokbotId,
    campaignId,
    members,
    membersTotal,
    memberPage,
    setMemberPage,
    memberPageSize,
    listReady,
    scanning,
    scanPaused,
    campaign,
    active,
    working,
    filterErr,
    post,
  } = useAudienceCampaign();

  const pageCount = useMemo(
    () => Math.max(1, Math.ceil(membersTotal / memberPageSize)),
    [membersTotal, memberPageSize],
  );

  useEffect(() => {
    if (memberPage > pageCount) setMemberPage(pageCount);
  }, [memberPage, pageCount, setMemberPage]);

  const rangeFrom = membersTotal ? (memberPage - 1) * memberPageSize + 1 : 0;
  const rangeTo = membersTotal
    ? Math.min(memberPage * memberPageSize, membersTotal)
    : 0;

  const { showBanner, dismiss } = useAudienceScanResultBanner({
    campaignId,
    scanning,
    scanStatus: campaign?.scan_status,
    lastScanAt: campaign?.last_scan_at,
    totalContacts: membersTotal,
  });

  useAudiencePageActions(
    <>
      <Button variant="outline" asChild>
        <Link href={`/grokbots/${grokbotId}/publicos/${campaignId}/filtros`}>
          Ajustar busca
        </Link>
      </Button>
      <Button
        variant="outline"
        disabled={working !== null || Boolean(filterErr)}
        onClick={() => void post("save")}
      >
        {working === "save"
          ? "Salvando…"
          : active
            ? "Salvar e enviar ao Grok"
            : "Salvar rascunho"}
      </Button>
      <Button disabled={!listReady} asChild>
        <Link href={`/grokbots/${grokbotId}/publicos/${campaignId}/ativar`}>
          {active ? "Ver ligação" : "Ligar ao Grok"}
        </Link>
      </Button>
    </>,
    [grokbotId, campaignId, listReady, active, working, filterErr, membersTotal],
  );

  if (!membersTotal && !scanning && !scanPaused) {
    return (
      <Card className="flex flex-col items-center gap-4 p-12 text-center">
        <p className="text-sm text-[var(--grokbott-text-secondary)]">
          Nenhum contato ainda. Ajuste os filtros e use <strong>Buscar contatos</strong>.
        </p>
      </Card>
    );
  }

  if ((scanning || scanPaused) && !membersTotal) {
    return (
      <div className="space-y-4">
        <AudienceScanStatus
          scanning={scanning}
          paused={scanPaused}
          scanProgressRaw={campaign?.scan_progress}
        />
        <Card className="overflow-hidden p-0">
          <div className="space-y-3 border-b border-border bg-[var(--grokbott-surface-2)] px-4 py-3">
            <Skeleton className="h-3 w-40" />
          </div>
          <div className="divide-y divide-border">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex gap-4 px-4 py-4">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-4 w-28" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {showBanner ? (
        <Alert variant="success" className="relative pr-12">
          <CheckCircle2 className="h-4 w-4 text-[var(--grokbott-success)]" />
          <AlertTitle>Busca concluída</AlertTitle>
          <AlertDescription>
            {membersTotal === 1
              ? "Encontramos 1 contato. A lista está pronta para revisar ou ligar ao Grok."
              : `Encontramos ${membersTotal} contatos. A lista está pronta para revisar ou ligar ao Grok.`}
          </AlertDescription>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-1.5 top-1.5 h-8 w-8"
            aria-label="Fechar aviso"
            onClick={dismiss}
          >
            <X className="h-4 w-4" />
          </Button>
        </Alert>
      ) : null}

      {scanning || scanPaused ? (
        <AudienceScanStatus
          compact
          scanning={scanning}
          paused={scanPaused}
          scanProgressRaw={campaign?.scan_progress}
        />
      ) : null}

      <div className="overflow-hidden rounded-xl border border-[var(--grokbott-hairline)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-2)] px-4 py-3">
          <p className="text-sm text-[var(--grokbott-text-secondary)]">
            <span className="font-semibold tabular-nums text-foreground">{membersTotal}</span>{" "}
            {membersTotal === 1 ? "contato" : "contatos"}
            {membersTotal > 0 ? (
              <span className="text-[var(--grokbott-text-secondary)]">
                {" "}
                · exibindo {rangeFrom}–{rangeTo}
              </span>
            ) : null}
          </p>
          <AudienceMembersPagination
            page={memberPage}
            pageCount={pageCount}
            disabled={scanning || scanPaused}
            onPageChange={setMemberPage}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-2)]/60 text-left text-xs font-medium text-[var(--grokbott-text-secondary)]">
              <tr>
                <th className="px-4 py-3">Contato</th>
                <th className="w-28 px-4 py-3">Status</th>
                <th className="min-w-[180px] px-4 py-3">Contexto</th>
                <th className="min-w-[200px] px-4 py-3">Dica para o Grok</th>
                <th className="w-36 px-4 py-3">ManyTalks</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr
                  key={m.conversation_id}
                  className="border-t border-[var(--grokbott-hairline)] align-top"
                >
                  <td className="px-4 py-4 font-medium">{m.contact_name}</td>
                  <td className="px-4 py-4 text-xs">{m.conv_status}</td>
                  <td className="px-4 py-4 text-xs leading-relaxed text-[var(--grokbott-text-secondary)]">
                    {m.loss_summary ?? "—"}
                  </td>
                  <td className="px-4 py-4 text-xs leading-relaxed">{m.approach_hint ?? "—"}</td>
                  <td className="px-4 py-4">
                    {m.conversation_url ? (
                      <a
                        href={m.conversation_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-[var(--grokbott-accent-sunset)] hover:underline"
                      >
                        Abrir conversa
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
              {!members.length && scanning ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[var(--grokbott-text-secondary)]">
                    Atualizando lista…
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {pageCount > 1 ? (
          <div className="border-t border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-2)]/40 px-4 py-3">
            <AudienceMembersPagination
              page={memberPage}
              pageCount={pageCount}
              disabled={scanning || scanPaused}
              onPageChange={setMemberPage}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}