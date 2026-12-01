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
  type RecoveryCampaignRow,
} from "@/lib/recovery/campaign-store";
import { recoveryFiltersLabel } from "@/lib/recovery/filters";
import { normalizeRecoveryFilters } from "@/lib/recovery/filters";
import {
  buildAudienceLibraryContract,
  buildAudienceWebhookMembers,
  type AudienceSlimMember,
} from "@/lib/recovery/audience-library";
import { jsonParse, nowIso, appUrl } from "@/lib/utils";

export type AudienceActivatedPayload = OutboundPayload & {
  event: "audience_activated";
  audience: {
    id: string;
    name: string;
    relay_mode: "exclusive" | "hybrid";
    filters_label: string;
    member_count: number;
    activated_at: string;
    members_first_page_url: string;
  };
  members: AudienceSlimMember[];
  members_delivery: {
    member_total: number;
    members_in_payload: number;
    payload_cap: number;
    complete_in_payload: boolean;
    pagination_required: boolean;
    pagination_notice: string | null;
    continue_from_offset: number | null;
    members_continue_url: string | null;
  };
  policy: {
    active_audience_ids: string[];
    block_outside_union: boolean;
  };
  library: ReturnType<typeof buildAudienceLibraryContract>;
  operator_instructions: string;
  autonomy: {
    summary: string;
    steps: string[];
  };
};

const OPERATOR_INSTRUCTIONS = [
  "Evento audience_activated: use members[] (lista enxuta) como fila principal.",
  "Se members_delivery.pagination_required=true, leia pagination_notice e pagine members_continue_url (Library, Bearer grk_live_…).",
  "Por membro: conversation_id + approach_hint + loss_summary; respeite can_proactive_now.",
  "Detalhe extra (labels, snippet, URL): GET Library /audiences/{id}/members.",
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

  const { members, delivery } = await buildAudienceWebhookMembers(grokbotId, audienceRow.id);
  const library = buildAudienceLibraryContract();
  const membersFirstPageUrl = `${appUrl()}/api/library/v1/audiences/${encodeURIComponent(audienceRow.id)}/members?offset=0&limit=${library.default_page_size}`;

  const active = await getActiveAudiences(grokbotId);
  const blockOutside = active.some((a) => audienceRelayMode(a) === "exclusive");

  const steps = [
    `Use members[] (${delivery.members_in_payload} itens) como base imediata.`,
    delivery.pagination_required
      ? `${delivery.pagination_notice ?? "Paginação obrigatória."} Continue em members_delivery.members_continue_url.`
      : `Lista completa no payload (total ${delivery.member_total}).`,
    "Para cada membro: approach_hint + loss_summary; conversation_id nas tools.",
    blockOutside
      ? "Modo exclusivo: plataforma bloqueia conversas fora da união."
      : "Modo híbrido: priorize a lista; demais conversas seguem o manifest.",
  ];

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
      member_count: delivery.member_total,
      activated_at: audienceRow.activatedAt ?? nowIso(),
      members_first_page_url: membersFirstPageUrl,
    },
    members,
    members_delivery: delivery,
    policy: {
      active_audience_ids: active.map((a) => a.id),
      block_outside_union: blockOutside,
    },
    library,
    operator_instructions: OPERATOR_INSTRUCTIONS,
    autonomy: {
      summary: delivery.pagination_required
        ? `Fila parcial no POST + paginação para ${delivery.member_total} contatos.`
        : `Fila completa (${delivery.member_total}) no POST.`,
      steps,
    },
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