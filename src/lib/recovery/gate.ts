import {
  getActiveAudiences,
  hasExclusiveActiveAudience,
  isInActiveAudienceUnion,
} from "@/lib/recovery/campaign-store";

export type AudienceGateDecision = {
  allow: boolean;
  reason: string;
  in_union: boolean;
  bypass_assignee: boolean;
};

export type CampaignGateDecision = {
  allow: boolean;
  reason: string;
  campaign_id: string | null;
};

/** Relay de message_created considerando união de públicos ativos. */
export async function decideAudienceRelay(
  grokbotId: string,
  conversationId: string,
  contactId: number | null,
): Promise<AudienceGateDecision> {
  const active = await getActiveAudiences(grokbotId);
  if (!active.length) {
    return {
      allow: true,
      reason: "sem público ativo",
      in_union: false,
      bypass_assignee: false,
    };
  }

  const inUnion = await isInActiveAudienceUnion(grokbotId, conversationId, contactId);
  const exclusive = await hasExclusiveActiveAudience(grokbotId);

  if (exclusive && !inUnion) {
    return {
      allow: false,
      reason: "fora dos públicos ativos (modo só este público)",
      in_union: false,
      bypass_assignee: false,
    };
  }

  if (inUnion) {
    return {
      allow: true,
      reason: "dentro da união de públicos ativos",
      in_union: true,
      bypass_assignee: true,
    };
  }

  return {
    allow: true,
    reason: "fora da união; regras normais de inbox/assignee",
    in_union: false,
    bypass_assignee: false,
  };
}

/** Compat. com logs antigos. */
export async function decideCampaignRelay(
  grokbotId: string,
  conversationId: string,
  contactId: number | null,
): Promise<CampaignGateDecision> {
  const d = await decideAudienceRelay(grokbotId, conversationId, contactId);
  const active = await getActiveAudiences(grokbotId);
  return {
    allow: d.allow,
    reason: d.reason,
    campaign_id: active[0]?.id ?? null,
  };
}