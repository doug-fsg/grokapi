import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbots, recoveryCampaigns } from "@/lib/db/schema";
import {
  audienceRelayMode,
  campaignStats,
  getActiveAudiences,
  listCampaignPreviewMembers,
  type RecoveryCampaignRow,
} from "@/lib/recovery/campaign-store";
import { enrichPreviewMember } from "@/lib/recovery/member-insights";
import { recoveryFiltersLabel, normalizeRecoveryFilters } from "@/lib/recovery/filters";
import { shouldSkipProactiveForStatus } from "@/lib/recovery/outreach";
import { COHORT_SIZE_MAX } from "@/lib/patterns/filters";
import { jsonParse, appUrl } from "@/lib/utils";

export const RUNTIME_AUDIENCE_PAGE_DEFAULT = 25;
export const RUNTIME_AUDIENCE_PAGE_MAX = 50;
/** Máximo de contatos na lista enxuta do webhook audience_activated. */
export const AUDIENCE_WEBHOOK_MEMBERS_MAX = COHORT_SIZE_MAX;

/** Lista enxuta no POST — detalhes extras na Library. */
export type AudienceSlimMember = {
  conversation_id: string;
  contact_id: number | null;
  contact_name: string;
  conv_status: string;
  inbox_id: number | null;
  loss_summary: string;
  approach_hint: string;
  can_proactive_now: boolean;
  skip_reason: string | null;
  had_proposal: boolean;
  outcome: string;
};

export type AudienceWebhookMembersBundle = {
  members: AudienceSlimMember[];
  delivery: {
    member_total: number;
    members_in_payload: number;
    payload_cap: number;
    complete_in_payload: boolean;
    pagination_required: boolean;
    pagination_notice: string | null;
    continue_from_offset: number | null;
    members_continue_url: string | null;
  };
};

export type RuntimeAudienceMember = {
  conversation_id: string;
  contact_id: number | null;
  contact_name: string;
  conv_status: string;
  inbox_id: number | null;
  conversation_url: string;
  labels: string[];
  kanban_stage: string | null;
  recovery: {
    outcome: string;
    how: string;
    loss_summary: string;
    approach_hint: string;
    last_client_snippet: string | null;
    had_proposal: boolean;
    lost_opportunity: boolean;
  };
  outreach: {
    can_proactive_now: boolean;
    skip_reason: string | null;
  };
};

function membersUrl(audienceId: string, offset = 0, limit = RUNTIME_AUDIENCE_PAGE_DEFAULT) {
  const base = `${appUrl()}/api/library/v1/audiences/${encodeURIComponent(audienceId)}/members`;
  const q = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  });
  return `${base}?${q.toString()}`;
}

export async function getAudienceForRuntime(
  grokbotId: string,
  audienceId: string,
): Promise<RecoveryCampaignRow | null> {
  const [row] = await getDb()
    .select()
    .from(recoveryCampaigns)
    .where(and(eq(recoveryCampaigns.id, audienceId), eq(recoveryCampaigns.grokbotId, grokbotId)))
    .limit(1);
  return row ?? null;
}

export async function buildRuntimeAudiencesIndex(grokbotId: string) {
  const [bot] = await getDb().select().from(grokbots).where(eq(grokbots.id, grokbotId)).limit(1);
  if (!bot) throw new Error("Bot não encontrado.");

  const active = await getActiveAudiences(grokbotId);
  const blockOutside = active.some((a) => audienceRelayMode(a) === "exclusive");

  const audiences = await Promise.all(
    active.map(async (a) => {
      const stats = await campaignStats(a.id);
      const filters = a.filtersJson
        ? normalizeRecoveryFilters(jsonParse(a.filtersJson, {}))
        : null;
      return {
        id: a.id,
        name: (a.name ?? "").trim() || "Público",
        relay_mode: audienceRelayMode(a),
        member_count: stats.total,
        activated_at: a.activatedAt,
        filters_label: filters ? recoveryFiltersLabel(filters) : "—",
        members_url: membersUrl(a.id, 0, RUNTIME_AUDIENCE_PAGE_DEFAULT),
      };
    }),
  );

  return {
    schema_version: "1.0" as const,
    grokbot_id: grokbotId,
    manytalks_account_id: bot.manytalksAccountId,
    policy: {
      active_audience_ids: active.map((a) => a.id),
      block_outside_union: blockOutside,
    },
    audiences,
    paging: {
      default_limit: RUNTIME_AUDIENCE_PAGE_DEFAULT,
      max_limit: RUNTIME_AUDIENCE_PAGE_MAX,
      members_url_template: `${appUrl()}/api/library/v1/audiences/{audience_id}/members?offset={offset}&limit={limit}`,
    },
  };
}

function toRuntimeMember(
  raw: Awaited<ReturnType<typeof listCampaignPreviewMembers>>[number],
  base: string,
  accountId: number,
): RuntimeAudienceMember {
  const enriched = enrichPreviewMember(raw, base, accountId);
  const skip = shouldSkipProactiveForStatus(enriched.conv_status);
  return {
    conversation_id: enriched.conversation_id,
    contact_id: enriched.contact_id,
    contact_name: enriched.contact_name,
    conv_status: enriched.conv_status,
    inbox_id: enriched.inbox_id,
    conversation_url: enriched.conversation_url ?? "",
    labels: enriched.labels,
    kanban_stage: enriched.stage,
    recovery: {
      outcome: enriched.outcome,
      how: enriched.how,
      loss_summary: enriched.loss_summary ?? "",
      approach_hint: enriched.approach_hint ?? "",
      last_client_snippet: enriched.last_client_snippet ?? null,
      had_proposal: Boolean(enriched.had_proposal),
      lost_opportunity: enriched.lost_opportunity,
    },
    outreach: {
      can_proactive_now: skip == null,
      skip_reason: skip === "resolved" ? "resolved" : skip === "not_open_status" ? skip : null,
    },
  };
}

export async function buildRuntimeAudienceMembersPage(
  grokbotId: string,
  audienceId: string,
  offset: number,
  limit: number,
) {
  const audience = await getAudienceForRuntime(grokbotId, audienceId);
  if (!audience) return null;

  const [bot] = await getDb().select().from(grokbots).where(eq(grokbots.id, grokbotId)).limit(1);
  if (!bot) return null;

  const safeLimit = Math.min(Math.max(limit, 1), RUNTIME_AUDIENCE_PAGE_MAX);
  const safeOffset = Math.max(0, offset);
  const stats = await campaignStats(audienceId);

  const rows = await listCampaignPreviewMembers(audienceId, {
    offset: safeOffset,
    limit: safeLimit,
  });
  const members = rows.map((m) => toRuntimeMember(m, bot.manytalksBase, bot.manytalksAccountId));

  const nextOffset = safeOffset + members.length;
  const hasMore = nextOffset < stats.total;

  return {
    schema_version: "1.0" as const,
    grokbot_id: grokbotId,
    audience: {
      id: audience.id,
      name: (audience.name ?? "").trim() || "Público",
      relay_mode: audienceRelayMode(audience),
      member_count: stats.total,
      activated_at: audience.activatedAt,
    },
    page: {
      offset: safeOffset,
      limit: safeLimit,
      returned: members.length,
      next_offset: hasMore ? nextOffset : null,
      has_more: hasMore,
      next_url: hasMore ? membersUrl(audienceId, nextOffset, safeLimit) : null,
    },
    members,
    usage: {
      tools_hint:
        "Use conversation_id em send_reply e start_conversation (Library tools). Personalize com recovery.approach_hint.",
      pagination:
        "Siga page.next_url até has_more=false antes de considerar a lista completa.",
    },
  };
}

export function toAudienceSlimMember(full: RuntimeAudienceMember): AudienceSlimMember {
  return {
    conversation_id: full.conversation_id,
    contact_id: full.contact_id,
    contact_name: full.contact_name,
    conv_status: full.conv_status,
    inbox_id: full.inbox_id,
    loss_summary: full.recovery.loss_summary,
    approach_hint: full.recovery.approach_hint,
    can_proactive_now: full.outreach.can_proactive_now,
    skip_reason: full.outreach.skip_reason,
    had_proposal: full.recovery.had_proposal,
    outcome: full.recovery.outcome,
  };
}

/** Até 200 slim no webhook; acima disso aviso + URL para paginar na Library. */
export async function buildAudienceWebhookMembers(
  grokbotId: string,
  audienceId: string,
): Promise<AudienceWebhookMembersBundle> {
  const [bot] = await getDb().select().from(grokbots).where(eq(grokbots.id, grokbotId)).limit(1);
  if (!bot) throw new Error("Bot não encontrado.");

  const stats = await campaignStats(audienceId);
  const cap = AUDIENCE_WEBHOOK_MEMBERS_MAX;
  const inPayload = Math.min(stats.total, cap);

  const rows = await listCampaignPreviewMembers(audienceId, { offset: 0, limit: inPayload });
  const members = rows
    .map((m) => toAudienceSlimMember(toRuntimeMember(m, bot.manytalksBase, bot.manytalksAccountId)));

  const paginationRequired = stats.total > cap;
  const continueOffset = paginationRequired ? cap : null;
  const continueUrl = paginationRequired
    ? membersUrl(audienceId, cap, RUNTIME_AUDIENCE_PAGE_DEFAULT)
    : null;

  const paginationNotice = paginationRequired
    ? `Lista completa: ${stats.total} contatos. Este payload traz os primeiros ${cap}. Busque o restante na Library (offset ${cap}+) com Bearer grk_live_… até cobrir member_total.`
    : stats.total > 0
      ? null
      : null;

  return {
    members,
    delivery: {
      member_total: stats.total,
      members_in_payload: members.length,
      payload_cap: cap,
      complete_in_payload: !paginationRequired && stats.total === members.length,
      pagination_required: paginationRequired,
      pagination_notice: paginationNotice,
      continue_from_offset: continueOffset,
      members_continue_url: continueUrl,
    },
  };
}

export function buildAudienceLibraryContract() {
  return {
    schema_version: "1.0" as const,
    auth_header: "Authorization",
    auth_value_format: "Bearer grk_live_…",
    audiences_index_url: `${appUrl()}/api/library/v1/audiences`,
    members_url_template: `${appUrl()}/api/library/v1/audiences/{audience_id}/members?offset={offset}&limit={limit}`,
    default_page_size: RUNTIME_AUDIENCE_PAGE_DEFAULT,
    max_page_size: RUNTIME_AUDIENCE_PAGE_MAX,
    workflow: [
      "1. GET audiences_index_url — públicos ativos e member_count.",
      "2. Para cada público, pagine members (next_url ou offset+=limit) até has_more=false.",
      "3. Por membro: leia recovery.approach_hint; use conversation_id nas tools.",
      "4. outreach.can_proactive_now=false em resolved — aguarde inbound ou reabra conforme política.",
    ],
  };
}