import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbots } from "@/lib/db/schema";
import { loadPublishedManifest } from "@/lib/manifest/load-published";
import {
  forwardToOutboundWebhook,
  getOutboundWebhook,
  type OutboundPayload,
} from "@/lib/runtime/outbound-forward";
import {
  audienceRelayMode,
  getActiveAudiences,
  listCampaignPreviewMembers,
  type RecoveryCampaignRow,
} from "@/lib/recovery/campaign-store";
import { enrichPreviewMember } from "@/lib/recovery/member-insights";
import { recoveryFiltersLabel } from "@/lib/recovery/filters";
import { normalizeRecoveryFilters } from "@/lib/recovery/filters";
import { jsonParse, nowIso } from "@/lib/utils";

export type AudienceActivatedMember = {
  conversation_id: string;
  contact_id: number | null;
  contact_name: string;
  conv_status: string;
  inbox_id: number | null;
  conversation_url: string;
  labels: string[];
  kanban_stage: string | null;
  loss_summary: string;
  approach_hint: string;
  last_client_snippet: string | null;
  outcome: string;
  how: string;
};

export type AudienceActivatedPayload = OutboundPayload & {
  event: "audience_activated";
  audience: {
    id: string;
    name: string;
    relay_mode: "exclusive" | "hybrid";
    filters_label: string;
    member_count: number;
    activated_at: string;
  };
  policy: {
    active_audience_ids: string[];
    /** true se algum público ativo está em modo exclusivo (bloqueia fora da união). */
    block_outside_union: boolean;
  };
  members: AudienceActivatedMember[];
  operator_instructions: string;
};

const OPERATOR_INSTRUCTIONS = [
  "Evento audience_activated: o operador ligou um público.",
  "Para cada item em members[], leia loss_summary e approach_hint.",
  "Escolha texto e tools por conversa (start_conversation em open/pending; não reabra resolved sem inbound).",
  "Não use mensagem única para todos.",
].join(" ");

export async function buildAudienceActivatedPayload(
  grokbotId: string,
  audienceRow: RecoveryCampaignRow,
): Promise<AudienceActivatedPayload> {
  const [bot] = await getDb()
    .select()
    .from(grokbots)
    .where(eq(grokbots.id, grokbotId))
    .limit(1);
  if (!bot) throw new Error("Bot não encontrado.");

  const manifest = await loadPublishedManifest(grokbotId);
  const filters = audienceRow.filtersJson
    ? normalizeRecoveryFilters(jsonParse(audienceRow.filtersJson, {}))
    : null;
  const filtersLabel = filters ? recoveryFiltersLabel(filters) : "—";

  const rows = await listCampaignPreviewMembers(audienceRow.id);
  const members: AudienceActivatedMember[] = rows.map((m) => {
    const enriched = enrichPreviewMember(m, bot.manytalksBase, bot.manytalksAccountId);
    return {
      conversation_id: enriched.conversation_id,
      contact_id: enriched.contact_id,
      contact_name: enriched.contact_name,
      conv_status: enriched.conv_status,
      inbox_id: enriched.inbox_id,
      conversation_url: enriched.conversation_url ?? "",
      labels: enriched.labels,
      kanban_stage: enriched.stage,
      loss_summary: enriched.loss_summary ?? "",
      approach_hint: enriched.approach_hint ?? "",
      last_client_snippet: enriched.last_client_snippet ?? null,
      outcome: enriched.outcome,
      how: enriched.how,
    };
  });

  const active = await getActiveAudiences(grokbotId);
  const blockOutside = active.some((a) => audienceRelayMode(a) === "exclusive");

  return {
    schema_version: "1.0",
    event: "audience_activated",
    grokbot_id: grokbotId,
    received_at: nowIso(),
    audience: {
      id: audienceRow.id,
      name: (audienceRow.name ?? "").trim() || "Público",
      relay_mode: audienceRelayMode(audienceRow),
      filters_label: filtersLabel,
      member_count: members.length,
      activated_at: audienceRow.activatedAt ?? nowIso(),
    },
    policy: {
      active_audience_ids: active.map((a) => a.id),
      block_outside_union: blockOutside,
    },
    members,
    operator_instructions: OPERATOR_INSTRUCTIONS,
    manytalks_account_id: bot.manytalksAccountId,
    manifest_version: manifest?.manifest_version ?? null,
  };
}

export async function sendAudienceActivatedToRuntime(
  grokbotId: string,
  audienceRow: RecoveryCampaignRow,
): Promise<{ ok: boolean; status: number; error?: string }> {
  const outbound = await getOutboundWebhook(grokbotId);
  if (!outbound?.url || !outbound.authValue) {
    throw new Error("Configure o webhook de respostas (Runtime) antes de ativar o público.");
  }
  const envelope = await buildAudienceActivatedPayload(grokbotId, audienceRow);
  return forwardToOutboundWebhook({
    grokbotId,
    url: outbound.url,
    authHeader: outbound.authHeader,
    authValue: outbound.authValue,
    envelope,
  });
}