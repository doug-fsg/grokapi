import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  recoveryCampaigns,
  recoveryCohortMembers,
} from "@/lib/db/schema";
import { jsonParse, nowIso } from "@/lib/utils";
import type { RecoveryFilters, RecoveryPreviewMember } from "@/lib/recovery/filters";
import type { RecoveryMergePolicy } from "@/lib/recovery/filters";
import { buildRecoveryInsights } from "@/lib/recovery/member-insights";

export type RecoveryCampaignRow = typeof recoveryCampaigns.$inferSelect;

export async function getOrCreateDraftCampaign(grokbotId: string): Promise<RecoveryCampaignRow> {
  const db = getDb();
  const [draft] = await db
    .select()
    .from(recoveryCampaigns)
    .where(and(eq(recoveryCampaigns.grokbotId, grokbotId), eq(recoveryCampaigns.status, "draft")))
    .orderBy(desc(recoveryCampaigns.updatedAt))
    .limit(1);
  if (draft) return draft;

  const id = crypto.randomUUID();
  const ts = nowIso();
  await db.insert(recoveryCampaigns).values({
    id,
    grokbotId,
    status: "draft",
    name: "Novo público",
    mergePolicy: "merge",
    relayMode: "exclusive",
    exclusiveInbound: true,
    createdAt: ts,
    updatedAt: ts,
  });
  const [row] = await db
    .select()
    .from(recoveryCampaigns)
    .where(eq(recoveryCampaigns.id, id))
    .limit(1);
  return row!;
}

export async function getActiveCampaign(grokbotId: string): Promise<RecoveryCampaignRow | null> {
  const rows = await getActiveAudiences(grokbotId);
  return rows[0] ?? null;
}

export async function getActiveAudiences(grokbotId: string): Promise<RecoveryCampaignRow[]> {
  return getDb()
    .select()
    .from(recoveryCampaigns)
    .where(and(eq(recoveryCampaigns.grokbotId, grokbotId), eq(recoveryCampaigns.status, "active")))
    .orderBy(desc(recoveryCampaigns.activatedAt));
}

export function audienceRelayMode(row: RecoveryCampaignRow): "exclusive" | "hybrid" {
  const mode = String(row.relayMode ?? "").toLowerCase();
  if (mode === "hybrid") return "hybrid";
  if (mode === "exclusive") return "exclusive";
  return row.exclusiveInbound ? "exclusive" : "hybrid";
}

export async function hasExclusiveActiveAudience(grokbotId: string): Promise<boolean> {
  const active = await getActiveAudiences(grokbotId);
  return active.some((a) => audienceRelayMode(a) === "exclusive");
}

export async function listAudiencesForBot(grokbotId: string): Promise<RecoveryCampaignRow[]> {
  return getDb()
    .select()
    .from(recoveryCampaigns)
    .where(eq(recoveryCampaigns.grokbotId, grokbotId))
    .orderBy(desc(recoveryCampaigns.updatedAt));
}

export async function getCampaignById(
  grokbotId: string,
  campaignId: string,
): Promise<RecoveryCampaignRow | null> {
  const [row] = await getDb()
    .select()
    .from(recoveryCampaigns)
    .where(and(eq(recoveryCampaigns.id, campaignId), eq(recoveryCampaigns.grokbotId, grokbotId)))
    .limit(1);
  return row ?? null;
}

export async function campaignStats(campaignId: string) {
  const db = getDb();
  const members = await db
    .select({
      memberStatus: recoveryCohortMembers.memberStatus,
      proactiveStatus: recoveryCohortMembers.proactiveStatus,
    })
    .from(recoveryCohortMembers)
    .where(eq(recoveryCohortMembers.campaignId, campaignId));
  const active = members.filter((m) => m.memberStatus === "active");
  return {
    total: active.length,
    proactive_sent: active.filter((m) => m.proactiveStatus === "sent").length,
    proactive_pending: active.filter((m) => m.proactiveStatus === "pending").length,
    proactive_skipped_resolved: active.filter((m) => m.proactiveStatus === "skipped_resolved")
      .length,
  };
}

/** União de todos os públicos ativos. */
export async function isInActiveAudienceUnion(
  grokbotId: string,
  conversationId: string,
  contactId: number | null,
): Promise<boolean> {
  const active = await getActiveAudiences(grokbotId);
  if (!active.length) return false;

  const db = getDb();
  const campaignIds = active.map((a) => a.id);

  const [hitConv] = await db
    .select({ id: recoveryCohortMembers.id })
    .from(recoveryCohortMembers)
    .where(
      and(
        eq(recoveryCohortMembers.grokbotId, grokbotId),
        inArray(recoveryCohortMembers.campaignId, campaignIds),
        eq(recoveryCohortMembers.conversationId, conversationId),
        eq(recoveryCohortMembers.memberStatus, "active"),
      ),
    )
    .limit(1);
  if (hitConv) return true;

  if (contactId != null) {
    const [hitContact] = await db
      .select({ id: recoveryCohortMembers.id })
      .from(recoveryCohortMembers)
      .where(
        and(
          eq(recoveryCohortMembers.grokbotId, grokbotId),
          inArray(recoveryCohortMembers.campaignId, campaignIds),
          eq(recoveryCohortMembers.contactId, contactId),
          eq(recoveryCohortMembers.memberStatus, "active"),
        ),
      )
      .limit(1);
    if (hitContact) return true;
  }
  return false;
}

/** @deprecated use isInActiveAudienceUnion */
export async function listActiveMembersForGate(
  grokbotId: string,
  conversationId: string,
  contactId: number | null,
): Promise<boolean> {
  return isInActiveAudienceUnion(grokbotId, conversationId, contactId);
}

export async function applyCohortMembers(opts: {
  campaignId: string;
  grokbotId: string;
  mergePolicy: RecoveryMergePolicy;
  members: RecoveryPreviewMember[];
  markDone?: boolean;
}) {
  const db = getDb();
  const ts = nowIso();
  const foundIds = new Set(opts.members.map((m) => m.conversation_id));

  if (opts.mergePolicy === "replace") {
    const existing = await db
      .select()
      .from(recoveryCohortMembers)
      .where(eq(recoveryCohortMembers.campaignId, opts.campaignId));
    for (const row of existing) {
      if (!foundIds.has(row.conversationId) && row.memberStatus === "active") {
        await db
          .update(recoveryCohortMembers)
          .set({ memberStatus: "removed" })
          .where(eq(recoveryCohortMembers.id, row.id));
      }
    }
  }

  for (const m of opts.members) {
    const [existing] = await db
      .select()
      .from(recoveryCohortMembers)
      .where(
        and(
          eq(recoveryCohortMembers.campaignId, opts.campaignId),
          eq(recoveryCohortMembers.conversationId, m.conversation_id),
        ),
      )
      .limit(1);
    const signals = {
      labels: m.labels,
      stage: m.stage,
      lost_opportunity: m.lost_opportunity,
      outcome: m.outcome,
      how: m.how,
      contact_name: m.contact_name,
      loss_summary: m.loss_summary,
      approach_hint: m.approach_hint,
      last_client_snippet: m.last_client_snippet,
      had_proposal: m.had_proposal,
    };
    if (existing) {
      await db
        .update(recoveryCohortMembers)
        .set({
          contactId: m.contact_id,
          convStatus: m.conv_status,
          inboxId: m.inbox_id,
          signalsJson: JSON.stringify(signals),
          memberStatus: "active",
        })
        .where(eq(recoveryCohortMembers.id, existing.id));
      continue;
    }
    await db.insert(recoveryCohortMembers).values({
      id: crypto.randomUUID(),
      campaignId: opts.campaignId,
      grokbotId: opts.grokbotId,
      conversationId: m.conversation_id,
      contactId: m.contact_id,
      convStatus: m.conv_status,
      inboxId: m.inbox_id,
      signalsJson: JSON.stringify(signals),
      proactiveStatus: "pending",
      memberStatus: "active",
      enrolledAt: ts,
    });
  }

  await db
    .update(recoveryCampaigns)
    .set({
      previewJson: JSON.stringify({ members: opts.members.slice(0, 200) }),
      lastScanAt: ts,
      ...(opts.markDone === false
        ? {}
        : { scanStatus: "done" as const, scanError: null }),
      updatedAt: ts,
    })
    .where(eq(recoveryCampaigns.id, opts.campaignId));
}

export async function listActiveMemberConversationIds(campaignId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ conversationId: recoveryCohortMembers.conversationId })
    .from(recoveryCohortMembers)
    .where(
      and(
        eq(recoveryCohortMembers.campaignId, campaignId),
        eq(recoveryCohortMembers.memberStatus, "active"),
      ),
    );
  return rows.map((r) => r.conversationId);
}

export async function listCampaignPreviewMembers(
  campaignId: string,
  opts?: { offset?: number; limit?: number },
): Promise<RecoveryPreviewMember[]> {
  const offset = Math.max(0, opts?.offset ?? 0);
  const limit = Math.min(Math.max(opts?.limit ?? 200, 1), 500);
  const rows = await getDb()
    .select()
    .from(recoveryCohortMembers)
    .where(
      and(
        eq(recoveryCohortMembers.campaignId, campaignId),
        eq(recoveryCohortMembers.memberStatus, "active"),
      ),
    )
    .orderBy(desc(sql`coalesce(${recoveryCohortMembers.enrolledAt}, '')`))
    .offset(offset)
    .limit(limit);

  return rows.map((row) => {
    const signals = jsonParse<Record<string, unknown>>(row.signalsJson ?? "{}", {});
    const labels = Array.isArray(signals.labels)
      ? (signals.labels as unknown[]).map(String)
      : [];
    const base: RecoveryPreviewMember = {
      conversation_id: row.conversationId,
      contact_id: row.contactId,
      contact_name: String(signals.contact_name ?? `conv-${row.conversationId}`),
      conv_status: row.convStatus,
      inbox_id: row.inboxId,
      stage: signals.stage != null ? String(signals.stage) : null,
      labels,
      lost_opportunity: Boolean(signals.lost_opportunity ?? true),
      outcome: String(signals.outcome ?? "indefinido"),
      how: String(signals.how ?? "—"),
      loss_summary:
        signals.loss_summary != null ? String(signals.loss_summary) : undefined,
      approach_hint:
        signals.approach_hint != null ? String(signals.approach_hint) : undefined,
      last_client_snippet:
        signals.last_client_snippet != null
          ? String(signals.last_client_snippet)
          : null,
      had_proposal: Boolean(signals.had_proposal),
    };
    if (!base.loss_summary || !base.approach_hint) {
      const ins = buildRecoveryInsights({
        how: base.how,
        outcome: base.outcome,
        stage: base.stage,
        labels: base.labels,
        conv_status: base.conv_status,
        lost_opportunity: base.lost_opportunity,
        last_client_snippet: base.last_client_snippet,
        had_proposal: base.had_proposal,
      });
      base.loss_summary = base.loss_summary ?? ins.loss_summary;
      base.approach_hint = base.approach_hint ?? ins.approach_hint;
    }
    return base;
  });
}

export function parseCampaignFilters(row: RecoveryCampaignRow): RecoveryFilters | null {
  if (!row.filtersJson) return null;
  return jsonParse(row.filtersJson, null as unknown as RecoveryFilters);
}

export async function createDraftAudience(grokbotId: string, name?: string) {
  const id = crypto.randomUUID();
  const ts = nowIso();
  await getDb().insert(recoveryCampaigns).values({
    id,
    grokbotId,
    status: "draft",
    name: (name ?? "Novo público").trim() || "Novo público",
    mergePolicy: "merge",
    relayMode: "exclusive",
    exclusiveInbound: true,
    createdAt: ts,
    updatedAt: ts,
  });
  const [row] = await getDb()
    .select()
    .from(recoveryCampaigns)
    .where(eq(recoveryCampaigns.id, id))
    .limit(1);
  return row!;
}