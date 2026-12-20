import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  grokbots,
  grokbotsConfig,
  grokbotsInboxes,
  grokbotsSecrets,
  recoveryCampaigns,
} from "@/lib/db/schema";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import { enqueueJob } from "@/lib/jobs/queue";
import { createManytalksClient } from "@/lib/manytalks/client";
import {
  fallbackBotInboxOptions,
  parseRecoveryInboxOptions,
} from "@/lib/recovery/account-inboxes";
import { unwrapLabelTitles } from "@/lib/manytalks/labels";
import { manytalksTokenFromEnc } from "@/lib/manytalks/token";
import { jsonParse, nowIso } from "@/lib/utils";
import { emptyKanban } from "@/lib/defaults";
import {
  assertRecoveryFilters,
  defaultRecoveryFilters,
  normalizeRecoveryFilters,
} from "@/lib/recovery/filters";
import {
  audienceRelayMode,
  campaignStats,
  createDraftAudience,
  getActiveAudiences,
  getCampaignById,
  getOrCreateDraftCampaign,
  listAudiencesForBot,
  listCampaignPreviewMembers,
} from "@/lib/recovery/campaign-store";
import { enrichPreviewMember } from "@/lib/recovery/member-insights";
import { sendAudienceActivatedToRuntime } from "@/lib/recovery/audience-activated";
import type { RecoveryPreviewMember } from "@/lib/recovery/filters";
import { typicalMinutesForRecovery } from "@/lib/recovery/scan-progress";
import { writeRecoveryScanProgress } from "@/lib/recovery/write-scan-progress";
import { clearRecoveryScanProgress } from "@/lib/recovery/write-scan-progress";
import {
  cancelRecoveryScan,
  pauseRecoveryScan,
  recoveryScanIsBusy,
  resumeRecoveryScan,
} from "@/lib/recovery/scan-control";

function publicScanProgress(raw: string | null): unknown {
  if (!raw) return null;
  const parsed = jsonParse<Record<string, unknown> | null>(raw, null);
  if (!parsed || typeof parsed !== "object") return null;
  const rest = { ...parsed };
  delete rest.checkpoint;
  return rest;
}

function relayModeFromBody(body: Record<string, unknown>): "exclusive" | "hybrid" {
  if (body.relay_mode === "hybrid") return "hybrid";
  if (body.exclusive_inbound === false) return "hybrid";
  return "exclusive";
}

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  const [bot] = await getDb().select().from(grokbots).where(eq(grokbots.id, id)).limit(1);
  if (!bot) return fail("Não encontrado.", 404);

  const allAudiences = await listAudiencesForBot(id);
  const draft = await getOrCreateDraftCampaign(id);
  const activeList = await getActiveAudiences(id);
  const url = new URL(req.url);
  const pickId = url.searchParams.get("campaignId");
  const picked = pickId ? await getCampaignById(id, pickId) : null;
  const campaign =
    picked ??
    allAudiences.find((a) => a.status === "active") ??
    draft;
  const stats = await campaignStats(campaign.id);

  const memberOffset = Math.max(0, Number(url.searchParams.get("memberOffset")) || 0);
  const memberLimit = Math.min(
    Math.max(Number(url.searchParams.get("memberLimit")) || 25, 1),
    100,
  );
  let memberRows = await listCampaignPreviewMembers(campaign.id, {
    offset: memberOffset,
    limit: memberLimit,
  });
  if (!memberRows.length) {
    const legacy = jsonParse<{ members?: RecoveryPreviewMember[] } | null>(
      campaign.previewJson,
      null,
    );
    memberRows = legacy?.members ?? [];
  }
  const members = memberRows.map((m) =>
    enrichPreviewMember(m, bot.manytalksBase, bot.manytalksAccountId),
  );

  const botInboxes = await getDb()
    .select({
      inboxId: grokbotsInboxes.inboxId,
      inboxName: grokbotsInboxes.inboxName,
    })
    .from(grokbotsInboxes)
    .where(eq(grokbotsInboxes.grokbotId, id));
  const configuredIds = new Set(botInboxes.map((i) => i.inboxId));
  let inboxes = fallbackBotInboxOptions(botInboxes);

  const [cfg] = await getDb()
    .select({ kanbanJson: grokbotsConfig.kanbanJson })
    .from(grokbotsConfig)
    .where(eq(grokbotsConfig.grokbotId, id))
    .limit(1);
  const kanban = jsonParse(cfg?.kanbanJson, emptyKanban());
  const kanbanStages = Array.isArray(kanban.stages_allowed) ? kanban.stages_allowed : [];

  let accountLabels: string[] = [];
  const [secrets] = await getDb()
    .select()
    .from(grokbotsSecrets)
    .where(eq(grokbotsSecrets.grokbotId, id))
    .limit(1);
  const token = manytalksTokenFromEnc(secrets?.manytalksTokenEnc);
  if (token) {
    const client = createManytalksClient({
      base: bot.manytalksBase,
      accountId: bot.manytalksAccountId,
      token,
    });
    try {
      accountLabels = unwrapLabelTitles(await client.listAccountLabels());
    } catch {
      accountLabels = [];
    }
    try {
      const parsed = parseRecoveryInboxOptions(await client.listInboxes(), configuredIds);
      if (parsed.length) inboxes = parsed;
    } catch {
      /* mantém fallback das inboxes do bot */
    }
  }

  const filters = campaign.filtersJson
    ? normalizeRecoveryFilters(jsonParse(campaign.filtersJson, {}))
    : defaultRecoveryFilters();

  return NextResponse.json({
    bot_name: bot.name,
    audiences: await Promise.all(
      allAudiences.map(async (a) => ({
        id: a.id,
        name: a.name ?? "Público",
        status: a.status,
        relay_mode: audienceRelayMode(a),
        member_count: (await campaignStats(a.id)).total,
        updated_at: a.updatedAt,
      })),
    ),
    active_audience_ids: activeList.map((a) => a.id),
    campaign: {
      id: campaign.id,
      name: campaign.name ?? "Público",
      status: campaign.status,
      scan_status: campaign.scanStatus,
      scan_progress: publicScanProgress(campaign.scanProgressJson),
      scan_error: campaign.scanError,
      merge_policy: campaign.mergePolicy,
      relay_mode: audienceRelayMode(campaign),
      last_scan_at: campaign.lastScanAt,
      activated_at: campaign.activatedAt,
      stats,
      preview: {
        members,
        member_offset: memberOffset,
        member_limit: memberLimit,
        member_total: stats.total,
      },
    },
    manytalks_account_id: bot.manytalksAccountId,
    draft_id: draft.id,
    default_filters: defaultRecoveryFilters(),
    filters,
    inboxes,
    labels: accountLabels,
    kanban_stages: kanbanStages,
  });
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "scan");

  const [bot] = await getDb().select().from(grokbots).where(eq(grokbots.id, id)).limit(1);
  if (!bot) return fail("Não encontrado.", 404);

  if (action === "new") {
    const created = await createDraftAudience(id, String(body.name ?? "Novo público"));
    return NextResponse.json({ ok: true, campaign_id: created.id, audience: created });
  }

  if (action === "pause") {
    const targetId = String(body.campaignId ?? "");
    const active = targetId
      ? await getCampaignById(id, targetId)
      : (await getActiveAudiences(id))[0];
    if (!active || active.status !== "active") return fail("Nenhum público ativo.", 400);
    await getDb()
      .update(recoveryCampaigns)
      .set({ status: "paused", updatedAt: nowIso() })
      .where(eq(recoveryCampaigns.id, active.id));
    return NextResponse.json({ ok: true, status: "paused", campaign_id: active.id });
  }

  let campaign = await getOrCreateDraftCampaign(id);
  if (body.campaignId) {
    const explicit = await getCampaignById(id, String(body.campaignId));
    if (explicit) campaign = explicit;
  }

  const namePatch =
    body.name != null ? { name: String(body.name).trim() || "Público" } : {};

  if (action === "pause_scan") {
    try {
      await pauseRecoveryScan({ grokbotId: id, campaignId: campaign.id });
      return NextResponse.json({ ok: true, campaign_id: campaign.id, scan_status: "paused" });
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Falha ao pausar.", 400);
    }
  }

  if (action === "cancel_scan") {
    try {
      await cancelRecoveryScan({ grokbotId: id, campaignId: campaign.id });
      return NextResponse.json({ ok: true, campaign_id: campaign.id, scan_status: "cancelled" });
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Falha ao cancelar.", 400);
    }
  }

  if (action === "resume_scan") {
    try {
      await resumeRecoveryScan({ grokbotId: id, campaignId: campaign.id });
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Falha ao continuar.", 400);
    }
    const resumeFilters = normalizeRecoveryFilters(campaign.filtersJson);
    await writeRecoveryScanProgress(
      campaign.id,
      {
        phase: "queued",
        label: "Retomando busca…",
        startedAt: nowIso(),
        typicalMinutes: typicalMinutesForRecovery(
          resumeFilters.useHeuristic,
          resumeFilters.maxConversations,
        ),
        conversationsTarget: resumeFilters.maxConversations,
      },
      { force: true },
    );
    const { readRecoveryScanCheckpoint } = await import("@/lib/recovery/scan-checkpoint");
    const { parseRecoveryScanProgress } = await import("@/lib/recovery/scan-progress");
    const checkpoint = await readRecoveryScanCheckpoint(campaign.id);
    const progress = campaign.scanProgressJson
      ? parseRecoveryScanProgress(jsonParse(campaign.scanProgressJson, null))
      : null;
    const scanMode = checkpoint?.scanMode ?? progress?.scanMode ?? "fresh";
    const filters = checkpoint?.filters ?? normalizeRecoveryFilters(campaign.filtersJson);
    const mergePolicy =
      checkpoint?.mergePolicy ?? (campaign.mergePolicy === "replace" ? "replace" : "merge");
    await enqueueJob("build_recovery_cohort", {
      grokbotId: id,
      campaignId: campaign.id,
      filters,
      mergePolicy,
      scanMode,
      excludeConversationIds: checkpoint?.excludeConversationIds,
    });
    return NextResponse.json({ ok: true, campaign_id: campaign.id, enqueued: "build_recovery_cohort" });
  }

  if (action === "scan" || action === "refresh") {
    if (recoveryScanIsBusy(campaign.scanStatus)) {
      return fail("Já existe uma busca em andamento. Pause, continue ou cancele antes.", 409);
    }
    const filters = normalizeRecoveryFilters(body.filters ?? campaign.filtersJson);
    const assertErr = assertRecoveryFilters(filters);
    if (assertErr) return fail(assertErr, 400);
    const scanMode = body.scanMode === "append" ? "append" : "fresh";
    const mergePolicy =
      scanMode === "append"
        ? "merge"
        : body.mergePolicy === "replace"
          ? "replace"
          : "merge";
    const ts = nowIso();
    const relay = relayModeFromBody(body);
    const typicalMinutes = typicalMinutesForRecovery(
      filters.useHeuristic,
      filters.maxConversations,
    );
    await getDb()
      .update(recoveryCampaigns)
      .set({
        filtersJson: JSON.stringify(filters),
        mergePolicy,
        scanStatus: "pending",
        scanError: null,
        relayMode: relay,
        exclusiveInbound: relay === "exclusive",
        updatedAt: ts,
        ...namePatch,
      })
      .where(eq(recoveryCampaigns.id, campaign.id));

    await clearRecoveryScanProgress(campaign.id);
    await writeRecoveryScanProgress(
      campaign.id,
      {
        phase: "queued",
        label: "Preparando busca no ManyTalks…",
        startedAt: ts,
        typicalMinutes,
        conversationsTarget: filters.maxConversations,
        scanMode,
      },
      { force: true },
    );

    await enqueueJob("build_recovery_cohort", {
      grokbotId: id,
      campaignId: campaign.id,
      filters,
      mergePolicy,
      scanMode,
    });
    return NextResponse.json({ ok: true, campaign_id: campaign.id, enqueued: "build_recovery_cohort" });
  }

  if (action === "save") {
    const filters = normalizeRecoveryFilters(body.filters ?? campaign.filtersJson);
    const assertErr = assertRecoveryFilters(filters);
    if (assertErr) return fail(assertErr, 400);
    const relay = relayModeFromBody(body);
    const mergePolicy = body.mergePolicy === "replace" ? "replace" : "merge";
    const ts = nowIso();
    await getDb()
      .update(recoveryCampaigns)
      .set({
        filtersJson: JSON.stringify(filters),
        mergePolicy,
        relayMode: relay,
        exclusiveInbound: relay === "exclusive",
        updatedAt: ts,
        ...namePatch,
      })
      .where(eq(recoveryCampaigns.id, campaign.id));

    const [saved] = await getDb()
      .select()
      .from(recoveryCampaigns)
      .where(eq(recoveryCampaigns.id, campaign.id))
      .limit(1);
    if (!saved) return fail("Público não encontrado.", 500);

    if (saved.status === "active") {
      const stats = await campaignStats(campaign.id);
      if (!stats.total) {
        return fail("Lista vazia. Busque contatos antes de avisar o Grok.", 400);
      }
      const fwd = await sendAudienceActivatedToRuntime(id, saved);
      if (!fwd.ok) {
        return fail(fwd.error ?? `Webhook falhou (HTTP ${fwd.status})`, 502);
      }
      return NextResponse.json({
        ok: true,
        campaign_id: campaign.id,
        synced: true,
        webhook_status: fwd.status,
      });
    }

    return NextResponse.json({ ok: true, campaign_id: campaign.id, synced: false });
  }

  if (action === "activate") {
    const filters = normalizeRecoveryFilters(body.filters ?? campaign.filtersJson);
    const assertErr = assertRecoveryFilters(filters);
    if (assertErr) return fail(assertErr, 400);

    const stats = await campaignStats(campaign.id);
    if (!stats.total) {
      return fail("Rode a busca antes (lista vazia).", 400);
    }

    const ts = nowIso();
    const relay = relayModeFromBody(body);

    await getDb()
      .update(recoveryCampaigns)
      .set({
        status: "active",
        filtersJson: JSON.stringify(filters),
        relayMode: relay,
        exclusiveInbound: relay === "exclusive",
        activatedAt: ts,
        updatedAt: ts,
        ...namePatch,
      })
      .where(eq(recoveryCampaigns.id, campaign.id));

    const [activated] = await getDb()
      .select()
      .from(recoveryCampaigns)
      .where(eq(recoveryCampaigns.id, campaign.id))
      .limit(1);
    if (!activated) return fail("Público não encontrado.", 500);

    const fwd = await sendAudienceActivatedToRuntime(id, activated);
    if (!fwd.ok) {
      await getDb()
        .update(recoveryCampaigns)
        .set({ status: "draft", updatedAt: nowIso() })
        .where(eq(recoveryCampaigns.id, campaign.id));
      return fail(fwd.error ?? `Webhook falhou (HTTP ${fwd.status})`, 502);
    }

    return NextResponse.json({
      ok: true,
      campaign_id: campaign.id,
      status: "active",
      event: "audience_activated",
      webhook_status: fwd.status,
    });
  }

  return fail("Ação inválida.", 400);
}