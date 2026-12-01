"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useAudienceCampaign } from "./audience-campaign-context";
import { useAudiencePageActions } from "./audience-action-bar";
import { AudienceOptionCard } from "./audience-ui";

export function AudienceActivatePanel() {
  const router = useRouter();
  const {
    grokbotId,
    campaignId,
    campaign,
    relayMode,
    setRelayMode,
    active,
    listReady,
    scanning,
    working,
    filterErr,
    post,
  } = useAudienceCampaign();

  useAudiencePageActions(
    <>
      <Button variant="outline" asChild>
        <Link href={`/grokbots/${grokbotId}/publicos/${campaignId}/contatos`}>Ver contatos</Link>
      </Button>
      <Button
        variant="outline"
        disabled={working !== null || Boolean(filterErr) || !listReady}
        onClick={() => void post("save")}
      >
        {working === "save"
          ? "Salvando…"
          : active
            ? "Salvar e enviar ao Grok"
            : "Salvar rascunho"}
      </Button>
      {active ? (
        <Button
          variant="secondary"
          disabled={working !== null}
          onClick={async () => {
            await post("pause");
            router.refresh();
          }}
        >
          Pausar público
        </Button>
      ) : (
        <Button
          variant="success"
          disabled={working !== null || scanning || Boolean(filterErr) || !listReady}
          onClick={() => void post("activate")}
        >
          Ligar e enviar lista
        </Button>
      )}
    </>,
    [
      grokbotId,
      campaignId,
      listReady,
      active,
      working,
      scanning,
      filterErr,
      relayMode,
    ],
  );

  if (!listReady) {
    return (
      <Card className="flex flex-col items-center gap-4 p-12 text-center">
        <p className="text-sm text-[var(--grokbott-text-secondary)]">
          Primeiro busque contatos em <strong>Montar busca</strong>.
        </p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-[var(--grokbott-text-secondary)]">
        {active
          ? `Este público está ligado com ${campaign?.stats?.total ?? 0} contatos. Mude o alcance abaixo e salve para o Grok atualizar.`
          : `Ao ligar, o Grok recebe ${campaign?.stats?.total ?? 0} contatos com contexto e decide cada mensagem.`}
      </p>
      <Card className="space-y-4 p-6">
        <Label className="text-sm">Quem o bot atende fora desta lista?</Label>
        <div className="grid gap-4 sm:grid-cols-2">
          <AudienceOptionCard
            selected={relayMode === "exclusive"}
            title="Só quem está na lista"
            hint="Fora da lista, o Grok não responde neste modo."
            onClick={() => setRelayMode("exclusive")}
          />
          <AudienceOptionCard
            selected={relayMode === "hybrid"}
            title="Lista em prioridade"
            hint="Na lista: foco total. Fora: regras normais do bot."
            onClick={() => setRelayMode("hybrid")}
          />
        </div>
      </Card>
    </div>
  );
}