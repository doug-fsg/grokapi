import { and, eq, lte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { relayCoalesceBuffers } from "@/lib/db/schema";
import { loadPublishedManifest } from "@/lib/manifest/load-published";
import { upsertDelayedJob } from "@/lib/jobs/queue";
import { getOutboundWebhook } from "@/lib/runtime/outbound-forward";
import type { OutboundEnvelope } from "@/lib/runtime/outbound-forward";
import { completeRelayForward } from "@/lib/runtime/relay-forward-complete";
import { mergeInboundMedia, type InboundMediaEnvelope } from "@/lib/runtime/inbound-media";
import { crmForBot } from "@/lib/crm/store";
import {
  mergeRelayContents,
  nextRelayFlushAt,
  relayCoalesceEnabled,
} from "@/lib/runtime/relay-coalesce-config";
import { nowIso } from "@/lib/utils";

export type RelayCoalesceDraft = {
  account_id: number;
  inbox_id: number;
  contact_id: number | null;
  contact_name: string | null;
  status: string;
  message_id: string;
  content: string;
  message_ids: string[];
  assignee_id?: number | null;
  auto_assigned?: boolean;
  relay_bucket?: OutboundEnvelope["manytalks"]["relay_bucket"];
  labels: string[];
  contact_snapshot: {
    conversationId: string;
    contactId: number | null;
    contactName: string | null;
    convStatus: string;
    kanbanStage?: string;
    labels: string[];
    inboxId: number;
    assigneeName?: string | null;
    assigneeId?: number | null;
  };
  inbound_media?: InboundMediaEnvelope;
};

function bufferRowId(grokbotId: string, conversationId: string) {
  return `${grokbotId}:${conversationId}`;
}

function flushJobId(grokbotId: string, conversationId: string) {
  return `flush_relay:${grokbotId}:${conversationId}`;
}

export function mergeCoalesceDrafts(prev: RelayCoalesceDraft, next: RelayCoalesceDraft): RelayCoalesceDraft {
  return {
    ...next,
    content: mergeRelayContents(prev.content, next.content),
    message_ids: [...new Set([...prev.message_ids, ...next.message_ids])],
    message_id: next.message_id,
    inbound_media: mergeInboundMedia(prev.inbound_media, next.inbound_media),
  };
}

async function scheduleFlushJob(grokbotId: string, conversationId: string, runAt: string) {
  await upsertDelayedJob(flushJobId(grokbotId, conversationId), "flush_relay_coalesce", {
    grokbotId,
    conversationId,
  }, runAt);
}

async function restoreCoalesceBuffer(removed: {
  id: string;
  grokbotId: string;
  conversationId: string;
  flushAt: string;
  draftJson: string;
}) {
  const db = getDb();
  const draft = JSON.parse(removed.draftJson) as RelayCoalesceDraft;
  const [existing] = await db
    .select()
    .from(relayCoalesceBuffers)
    .where(eq(relayCoalesceBuffers.id, removed.id))
    .limit(1);
  if (!existing) {
    await db.insert(relayCoalesceBuffers).values({
      id: removed.id,
      grokbotId: removed.grokbotId,
      conversationId: removed.conversationId,
      flushAt: removed.flushAt,
      draftJson: removed.draftJson,
    });
    return;
  }
  const merged = mergeCoalesceDrafts(JSON.parse(existing.draftJson) as RelayCoalesceDraft, draft);
  await db
    .update(relayCoalesceBuffers)
    .set({ draftJson: JSON.stringify(merged) })
    .where(eq(relayCoalesceBuffers.id, removed.id));
}

export async function bufferClientRelayForward(input: {
  grokbotId: string;
  conversationId: string;
  draft: RelayCoalesceDraft;
}) {
  if (!relayCoalesceEnabled()) {
    return { coalesced: false as const };
  }
  const db = getDb();
  const rowId = bufferRowId(input.grokbotId, input.conversationId);
  const flushAt = nextRelayFlushAt();

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(relayCoalesceBuffers)
      .where(eq(relayCoalesceBuffers.id, rowId))
      .limit(1);

    let draft = input.draft;
    if (existing) {
      draft = mergeCoalesceDrafts(JSON.parse(existing.draftJson) as RelayCoalesceDraft, input.draft);
    }

    await tx
      .insert(relayCoalesceBuffers)
      .values({
        id: rowId,
        grokbotId: input.grokbotId,
        conversationId: input.conversationId,
        flushAt,
        draftJson: JSON.stringify(draft),
      })
      .onConflictDoUpdate({
        target: relayCoalesceBuffers.id,
        set: {
          flushAt,
          draftJson: JSON.stringify(draft),
        },
      });
  });

  await scheduleFlushJob(input.grokbotId, input.conversationId, flushAt);

  return { coalesced: true as const, flushAt };
}

/** Rede de segurança se o job de flush foi perdido (ex. corrida com status running). */
export async function flushDueRelayCoalesceBuffers(limit = 15) {
  const db = getDb();
  const now = nowIso();
  const due = await db
    .select({
      grokbotId: relayCoalesceBuffers.grokbotId,
      conversationId: relayCoalesceBuffers.conversationId,
    })
    .from(relayCoalesceBuffers)
    .where(lte(relayCoalesceBuffers.flushAt, now))
    .limit(limit);
  for (const row of due) {
    await flushRelayCoalesce(row.grokbotId, row.conversationId);
  }
  return due.length;
}

export async function flushRelayCoalesce(grokbotId: string, conversationId: string) {
  const db = getDb();
  const rowId = bufferRowId(grokbotId, conversationId);
  const [row] = await db
    .select()
    .from(relayCoalesceBuffers)
    .where(eq(relayCoalesceBuffers.id, rowId))
    .limit(1);
  if (!row) return { skipped: true, reason: "buffer vazio" };

  const flushMs = Date.parse(row.flushAt);
  if (Number.isFinite(flushMs) && flushMs > Date.now()) {
    await scheduleFlushJob(grokbotId, conversationId, row.flushAt);
    return { skipped: true, reason: "ainda no debounce" };
  }

  const manifest = await loadPublishedManifest(grokbotId);
  if (!manifest) {
    await scheduleFlushJob(grokbotId, conversationId, nextRelayFlushAt());
    return { skipped: true, reason: "manifesto ausente" };
  }

  const outbound = await getOutboundWebhook(grokbotId);
  if (!outbound?.url || !outbound.authValue) {
    return { skipped: true, reason: "sem webhook de respostas" };
  }

  const now = nowIso();
  const removed = await db
    .delete(relayCoalesceBuffers)
    .where(
      and(
        eq(relayCoalesceBuffers.id, rowId),
        eq(relayCoalesceBuffers.flushAt, row.flushAt),
        lte(relayCoalesceBuffers.flushAt, now),
      ),
    )
    .returning();
  if (!removed.length) {
    const [again] = await db
      .select()
      .from(relayCoalesceBuffers)
      .where(eq(relayCoalesceBuffers.id, rowId))
      .limit(1);
    if (again) {
      await scheduleFlushJob(grokbotId, conversationId, again.flushAt);
    }
    return { skipped: true, reason: "corrida ou estendido" };
  }

  const draft = JSON.parse(removed[0].draftJson) as RelayCoalesceDraft;
  const envelope: OutboundEnvelope = {
    schema_version: "1.0",
    event: "message_created",
    grokbot_id: grokbotId,
    manytalks: {
      account_id: draft.account_id,
      conversation_id: conversationId,
      inbox_id: draft.inbox_id,
      contact_id: draft.contact_id,
      contact_name: draft.contact_name,
      status: draft.status,
      message_id: draft.message_id,
      from: "client",
      content: draft.content,
      assignee_id: draft.assignee_id,
      auto_assigned: draft.auto_assigned,
      relay_bucket: draft.relay_bucket,
      ...(draft.inbound_media ? { inbound_media: draft.inbound_media } : {}),
    },
    labels: draft.labels,
    lead: await crmForBot(grokbotId).loadByConversation(conversationId),
    received_at: nowIso(),
  };

  const fwd = await completeRelayForward({
    grokbotId,
    envelope,
    outbound: outbound as NonNullable<typeof outbound> & { url: string; authValue: string },
    contactSnapshot: draft.contact_snapshot,
    relayContent: draft.content,
  });

  if (!fwd.ok) {
    await restoreCoalesceBuffer(removed[0]);
    const retryAt = new Date(Date.now() + 5_000).toISOString();
    await scheduleFlushJob(grokbotId, conversationId, retryAt);
    return { ok: false, forwarded: false, status: fwd.status, restored: true };
  }

  return { ok: true, forwarded: true, status: fwd.status, message_ids: draft.message_ids };
}