import type { RecoveryPreviewMember } from "@/lib/recovery/filters";

export function manytalksConversationUrl(
  base: string,
  accountId: number,
  displayId: string,
): string {
  const root = base.replace(/\/+$/, "");
  return `${root}/app/accounts/${accountId}/conversations/${displayId}`;
}

type InsightInput = Pick<
  RecoveryPreviewMember,
  "how" | "outcome" | "stage" | "labels" | "conv_status" | "lost_opportunity"
> & {
  last_client_snippet?: string | null;
  had_proposal?: boolean;
};

export function buildRecoveryInsights(input: InsightInput): {
  loss_summary: string;
  approach_hint: string;
} {
  const parts: string[] = [];

  if (input.labels.length) {
    parts.push(`Etiquetas: ${input.labels.slice(0, 4).join(", ")}`);
  }
  if (input.stage) {
    parts.push(`Funil: ${input.stage}`);
  }
  if (input.conv_status === "resolved") {
    parts.push("Conversa encerrada sem fechamento");
  }

  const how = input.how || "";
  if (how && how !== "crm" && how !== "—") {
    parts.push(how);
  } else if (input.how === "crm" && !parts.length) {
    parts.push("Marcada no CRM como oportunidade de perda");
  }

  if (input.outcome === "nao_fechou" && !parts.some((p) => /recusa|proposta|resolvida/i.test(p))) {
    parts.push("Sinal comercial de não fechamento");
  }

  const loss_summary =
    parts.length > 0
      ? parts.join(" · ")
      : input.lost_opportunity
        ? "Oportunidade perdida (filtro da lista)"
        : "Selecionado para recuperação";

  let approach_hint = "Retome com tom leve; pergunte se ainda faz sentido falar do assunto.";

  if (/recusa|desistir|sem interesse/i.test(how)) {
    approach_hint =
      "Valide a decisão; ofereça uma alternativa (prazo, condição ou outro plano) sem insistir.";
  } else if (/proposta|sem fechamento claro/i.test(how) || input.had_proposal) {
    approach_hint =
      "Relembre o valor da proposta; confirme dúvidas objetivas (preço, prazo, forma de pagamento).";
  } else if (/sem resposta|oportunidade perdida/i.test(how) || input.conv_status === "resolved") {
    approach_hint =
      "Mensagem curta de follow-up; facilite responder (sim/não ou uma pergunta só).";
  } else if (input.stage) {
    approach_hint = `Retomar a partir do estágio «${input.stage}»; alinhar próximo passo concreto.`;
  } else if (input.labels.length) {
    approach_hint = `Contexto CRM («${input.labels[0]}»); personalizar a oferta conforme o motivo registrado.`;
  }

  if (input.last_client_snippet) {
    approach_hint += ` Última fala do cliente: «${input.last_client_snippet.slice(0, 100)}».`;
  }

  return { loss_summary, approach_hint };
}

export function enrichPreviewMember(
  raw: RecoveryPreviewMember,
  base: string,
  accountId: number,
): RecoveryPreviewMember & { conversation_url: string } {
  const insights =
    raw.loss_summary && raw.approach_hint
      ? { loss_summary: raw.loss_summary, approach_hint: raw.approach_hint }
      : buildRecoveryInsights({
          how: raw.how,
          outcome: raw.outcome,
          stage: raw.stage,
          labels: raw.labels,
          conv_status: raw.conv_status,
          lost_opportunity: raw.lost_opportunity,
          last_client_snippet: raw.last_client_snippet,
          had_proposal: raw.had_proposal,
        });

  return {
    ...raw,
    loss_summary: insights.loss_summary,
    approach_hint: insights.approach_hint,
    conversation_url: manytalksConversationUrl(base, accountId, raw.conversation_id),
  };
}