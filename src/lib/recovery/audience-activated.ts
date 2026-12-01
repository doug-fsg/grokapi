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
  campaignStats,
  getActiveAudiences,
  type RecoveryCampaignRow,
} from "@/lib/recovery/campaign-store";
import { recoveryFiltersLabel } from "@/lib/recovery/filters";
import { normalizeRecoveryFilters } from "@/lib/recovery/filters";
import {
  buildAudienceLibraryContract,
  sampleRuntimeAudienceMembers,
  type RuntimeAudienceMember,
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
    /** Primeira página da lista (autonomia: use library API para o restante). */
    members_first_page_url: string;
  };
  policy: {
    active_audience_ids: string[];
    block_outside_union: boolean;
  };
  library: ReturnType<typeof buildAudienceLibraryContract>;
  members_preview: RuntimeAudienceMember[];
  operator_instructions: string;
  autonomy: {
    summary: string;
    steps: string[];
  };
};

const OPERATOR_INSTRUCTIONS = [
  "Evento audience_activated: um público foi ligado.",
  "NÃO espere a lista inteira neste POST — use library.audiences_index_url e members_first_page_url (Bearer grk_live_…).",
  "Paginação: siga page.next_url até has_more=false.",
  "Por membro use conversation_id + recovery.approach_hint; tools via /api/library/v1/tools.",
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

  const stats = await campaignStats(audienceRow.id);
  const library = buildAudienceLibraryContract();
  const membersFirstPageUrl = `${appUrl()}/api/library/v1/audiences/${encodeURIComponent(audienceRow.id)}/members?offset=0&limit=${library.default_page_size}`;

  const membersPreview = await sampleRuntimeAudienceMembers(grokbotId, audienceRow.id, 3);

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
      member_count: stats.total,
      activated_at: audienceRow.activatedAt ?? nowIso(),
      members_first_page_url: membersFirstPageUrl,
    },
    policy: {
      active_audience_ids: active.map((a) => a.id),
      block_outside_union: blockOutside,
    },
    library,
    members_preview: membersPreview,
    operator_instructions: OPERATOR_INSTRUCTIONS,
    autonomy: {
      summary:
        "Busque e pagine a lista você mesmo; chame contatos com tools; respeite outreach.can_proactive_now.",
      steps: [
        `GET ${library.audiences_index_url} (Authorization: Bearer <grk_live_…>).`,
        `GET ${membersFirstPageUrl} e repita com page.next_url até carregar todos os ${stats.total} contatos.`,
        "Para cada membro: personalize com recovery.loss_summary e approach_hint; use conversation_id em send_reply ou start_conversation.",
        blockOutside
          ? "Modo exclusivo: só atenda quem está na união de públicos ativos (a plataforma bloqueia o resto)."
          : "Modo híbrido: priorize a lista; demais conversas seguem regras normais do manifest.",
      ],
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