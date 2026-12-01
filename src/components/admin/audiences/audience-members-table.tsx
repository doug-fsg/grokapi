"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAudienceCampaign } from "./audience-campaign-context";
import { useAudiencePageActions } from "./audience-action-bar";

export function AudienceMembersTable() {
  const {
    grokbotId,
    campaignId,
    members,
    listReady,
    scanning,
    active,
    working,
    filterErr,
    post,
  } = useAudienceCampaign();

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
      <Button variant="success" disabled={!listReady} asChild>
        <Link href={`/grokbots/${grokbotId}/publicos/${campaignId}/ativar`}>
          {active ? "Ver ligação" : "Ligar ao Grok"}
        </Link>
      </Button>
    </>,
    [grokbotId, campaignId, listReady, active, working, filterErr, members.length],
  );

  if (!members.length && !scanning) {
    return (
      <Card className="flex flex-col items-center gap-4 p-12 text-center">
        <p className="text-sm text-[var(--grokbott-text-secondary)]">
          Nenhum contato ainda. Ajuste os filtros e use <strong>Buscar contatos</strong>.
        </p>
      </Card>
    );
  }

  if (scanning && !members.length) {
    return (
      <Card className="p-12 text-center text-sm text-[var(--grokbott-text-secondary)]">
        Buscando conversas… esta página atualiza sozinha.
      </Card>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--grokbott-hairline)]">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-[var(--grokbott-surface-2)] text-left text-xs font-medium text-[var(--grokbott-text-secondary)]">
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
        </tbody>
      </table>
    </div>
  );
}