"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LabelPicker } from "@/components/admin/label-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAudienceCampaign } from "./audience-campaign-context";
import { useAudiencePageActions } from "./audience-action-bar";
import { AudienceRescanDialog } from "./audience-rescan-dialog";
import { AudienceOptionCard, AudienceToggleChip, audienceSelectCls } from "./audience-ui";
import { parseRecoveryScanProgress } from "@/lib/recovery/scan-progress";

function MaxContactsLabel({ max }: { max: number }) {
  return (
    <div className="flex items-center justify-between">
      <Label htmlFor="recovery-max">Limite desta busca</Label>
      <span className="text-sm font-semibold tabular-nums text-[var(--grokbott-accent-sunset)]">
        {max} contatos
      </span>
    </div>
  );
}

export function AudienceFiltersForm() {
  const router = useRouter();
  const [rescanOpen, setRescanOpen] = useState(false);
  const {
    grokbotId,
    campaignId,
    filters,
    setFilters,
    crmOn,
    setCrmOn,
    inboxes,
    accountLabels,
    kanbanStages,
    audienceName,
    setAudienceName,
    working,
    filterErr,
    listReady,
    scanning,
    scanPaused,
    campaign,
    active,
    post,
  } = useAudienceCampaign();

  const scanPct = parseRecoveryScanProgress(campaign?.scan_progress)?.percent;

  async function runScan(scanMode: "fresh" | "append") {
    const ok = await post("scan", {
      scanMode,
      mergePolicy: scanMode === "append" ? "merge" : "replace",
    });
    if (ok) router.push(`/grokbots/${grokbotId}/publicos/${campaignId}/contatos`);
  }

  function onSearchClick() {
    if (listReady) {
      setRescanOpen(true);
      return;
    }
    void runScan("fresh");
  }

  async function confirmRescan() {
    setRescanOpen(false);
    await runScan("append");
  }

  useAudiencePageActions(
    <>
      {listReady ? (
        <Button variant="outline" asChild>
          <Link href={`/grokbots/${grokbotId}/publicos/${campaignId}/contatos`}>Ver contatos</Link>
        </Button>
      ) : null}
      <Button
        variant="outline"
        disabled={Boolean(filterErr) || working !== null}
        onClick={() => void post("save")}
      >
        {working === "save"
          ? "Salvando…"
          : active
            ? "Salvar e enviar ao Grok"
            : "Salvar"}
      </Button>
      <Button
        disabled={Boolean(filterErr) || working !== null || scanning || scanPaused}
        onClick={onSearchClick}
      >
        {scanning
          ? scanPct != null && scanPct > 0
            ? `Buscando… ${scanPct}%`
            : "Buscando…"
          : scanPaused
            ? "Busca pausada"
            : listReady
              ? "Buscar próximo lote"
              : "Buscar contatos"}
      </Button>
    </>,
    [
      grokbotId,
      campaignId,
      listReady,
      filterErr,
      working,
      scanning,
      scanPaused,
      active,
      audienceName,
      filters.maxConversations,
      filters.status,
    ],
  );

  return (
    <>
      <AudienceRescanDialog
        open={rescanOpen}
        onOpenChange={setRescanOpen}
        busy={working === "scan" || scanning}
        onUpdateList={confirmRescan}
      />

      <div className="flex max-w-3xl flex-col gap-6">
        <Card className="space-y-5 p-5">
          <div className="space-y-2">
            <Label htmlFor="audience-name">Nome do público</Label>
            <Input
              id="audience-name"
              value={audienceName}
              onChange={(e) => setAudienceName(e.target.value)}
              placeholder="Ex.: Recuperação março"
              maxLength={120}
              autoComplete="off"
            />
          </div>
          <p className="text-sm font-medium">Tipo de conversa</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["resolved", "Encerradas", "Foco em recuperação"],
                ["open", "Abertas", "Ainda em atendimento"],
                ["all", "Todas", "Busca mais pesada"],
              ] as const
            ).map(([value, title, hint]) => (
              <AudienceOptionCard
                key={value}
                selected={filters.status === value}
                title={title}
                hint={hint}
                onClick={() => setFilters({ ...filters, status: value })}
              />
            ))}
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="recovery-inbox">Inbox</Label>
              <select
                id="recovery-inbox"
                className={audienceSelectCls}
                value={filters.inboxId ?? ""}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    inboxId: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">Todas (WhatsApp e API)</option>
                {inboxes.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name ?? i.id}
                    {i.kind === "api" ? " · API" : ""}
                    {i.configured ? " · no bot" : ""}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[var(--grokbott-text-secondary)]">
                “no bot” = inbox ligada a este ManyTalks Bot.
              </p>
            </div>
            <div className="space-y-3">
              <MaxContactsLabel max={filters.maxConversations} />
              <input
                id="recovery-max"
                type="range"
                min={5}
                max={200}
                step={5}
                value={filters.maxConversations}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    maxConversations: Number(e.target.value),
                  })
                }
                className="w-full accent-[var(--grokbott-accent-sunset)]"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <AudienceToggleChip
              on={filters.useHeuristic}
              label="Refinar com texto (remarketing)"
              onToggle={() => setFilters({ ...filters, useHeuristic: !filters.useHeuristic })}
            />
            <AudienceToggleChip
              on={crmOn}
              label="Etiqueta ou kanban"
              onToggle={() => setCrmOn(!crmOn)}
            />
          </div>
        </Card>

        {crmOn ? (
          <Card className="space-y-5 p-6">
            <Label>Filtrar perda no CRM</Label>
            <LabelPicker
              options={accountLabels}
              value={filters.loseLabels}
              onChange={(loseLabels) => setFilters({ ...filters, loseLabels })}
            />
            <LabelPicker
              options={kanbanStages}
              value={filters.loseStages}
              onChange={(loseStages) => setFilters({ ...filters, loseStages })}
            />
          </Card>
        ) : null}

        {filterErr ? <p className="text-sm text-[var(--grokbott-danger)]">{filterErr}</p> : null}
        <p className="text-xs text-[var(--grokbott-text-secondary)]">
          Entram conversas das inboxes WhatsApp e API da conta. O limite é quantas conversas entram
          na lista (inbox e tipo). Com{" "}
          <strong>Refinar com texto</strong>, lemos mais mensagens por conversa, priorizamos
          propostas e interesse sem fechamento, e só excluímos venda fechada de verdade, suporte
          puro e recusa explícita. A busca roda em segundo plano, em lotes, e pode ser pausada ou
          cancelada. Em base grande pode levar mais tempo.
        </p>
        {active && listReady ? (
          <p className="text-xs text-[var(--grokbott-text-secondary)]">
            Depois de atualizar a lista, use <strong>Salvar e enviar ao Grok</strong>.
          </p>
        ) : null}
      </div>
    </>
  );
}