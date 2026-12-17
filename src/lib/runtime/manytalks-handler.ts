import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  conversationStates,
  grokbots,
  processedMessages,
} from "@/lib/db/schema";
import { loadPublishedManifest } from "@/lib/manifest/load-published";
import { writeActionLog } from "@/lib/logs/write";
import { extractInboxId, loadBotGate, shouldProcessInbox } from "@/lib/runtime/inbox-filter";
import { resolveMessageRelayContent } from "@/lib/runtime/message-relay-content";
import { digestMessageWebhook } from "@/lib/runtime/turn-context";
import { getOutboundWebhook, type OutboundEnvelope } from "@/lib/runtime/outbound-forward";
import { bufferClientRelayForward } from "@/lib/runtime/relay-coalesce";
import { completeRelayForward } from "@/lib/runtime/relay-forward-complete";
import { relayCoalesceEnabled } from "@/lib/runtime/relay-coalesce-config";
import { nowIso } from "@/lib/utils";
import { crmForBot } from "@/lib/crm/store";
import { rememberConversationContact } from "@/lib/runtime/remember-contact";
import { pickAssigneeName, pickKanbanStage } from "@/lib/patterns/listing";
import type { ManifestV1 } from "@/lib/types/manifest";
import { tryAutoAssignOnMessage } from "@/lib/runtime/auto-assign";
import {
  assigneeIdFromConversation,
  decideRelayByAssignee,
} from "@/lib/runtime/relay-assignee-filter";
import { isInActiveAudienceUnion } from "@/lib/recovery/campaign-store";
import { decideAudienceRelay } from "@/lib/recovery/gate";
import { dropPendingBecausePaused, resolvePendingTurn } from "@/lib/runtime/pending-relay-turn";
import { isPublicOutgoingMessage } from "@/lib/runtime/turn-context";

type Payload = Record<string, unknown>;

function nested(obj: Payload, ...keys: string[]) {
  let cur: unknown = obj;
  for (const k of keys) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = (cur as Payload)[k];
  }
  return cur;
}

export function extractAccountId(body: Payload) {
  const id =
    nested(body, "account", "id") ??
    body.account_id ??
    nested(body, "conversation", "account_id");
  return Number(id);
}

export async function resolveGrokbotByAccount(accountId: number) {
  const [bot] = await getDb()
    .select()
    .from(grokbots)
    .where(eq(grokbots.manytalksAccountId, accountId))
    .limit(1);
  return bot ?? null;
}

export async function handleManytalksWebhook(body: Payload) {
  const event = String(body.event ?? body.event_type ?? "");
  const accountId = extractAccountId(body);
  if (!accountId) return { skipped: true, reason: "sem account_id" };
  const bot = await resolveGrokbotByAccount(accountId);
  if (!bot) return { skipped: true, reason: "grokbot não encontrado" };

  const gate = await loadBotGate(bot.id);
  if (!gate) return { skipped: true, reason: "grokbot não encontrado" };
  if (!gate.enabled) {
    return { skipped: true, reason: "pausado (webhooks/API off)" };
  }

  const inboxId = extractInboxId(body);
  const inboxOk = shouldProcessInbox(inboxId, gate.inboxIds);
  if (inboxOk !== true) {
    return { skipped: true, reason: inboxOk };
  }

  const manifest = await loadPublishedManifest(bot.id);
  if (!manifest) {
    return { skipped: true, reason: "manifesto não publicado — Publicar no painel" };
  }

  if (event === "contact_kanban_stage_changed") {
    return handleKanbanPause(manifest, body);
  }
  if (event && event !== "message_created") {
    return { skipped: true, reason: `evento ${event}` };
  }
  return handleMessageCreated(manifest, body, inboxId!);
}

async function handleKanbanPause(manifest: ManifestV1, body: Payload) {
  const stage = String(
    nested(body, "pipeline_position", "stage_id") ?? "",
  );
  const convId = String(
    nested(body, "pipeline_position", "metadata", "primary_conversation_id") ??
      nested(body, "conversation", "id") ??
      "",
  );
  if (convId) {
    if (stage && manifest.kanban.pause_bot_stages.includes(stage)) {
      await upsertPause(manifest.grokbot.id, convId, "kanban_webhook");
    }
    await rememberConversationContact({
      grokbotId: manifest.grokbot.id,
      conversationId: convId,
      kanbanStage: stage || undefined,
    });
  }
  return { ok: true, event: "contact_kanban_stage_changed" };
}

async function handleMessageCreated(
  manifest: ManifestV1,
  body: Payload,
  inboxId: number,
) {
  const digest = digestMessageWebhook(body);
  const message = (body.message ?? nested(body, "payload") ?? body) as Payload;
  const conversationId = digest.conversation_id;
  const messageId = digest.message_id;
  if (conversationId && messageId && isPublicOutgoingMessage(message) && digest.content.trim()) {
    await resolvePendingTurn(manifest.grokbot.id, conversationId, "agent_replied");
  }
  const incoming = digest.from === "client";
  if (manifest.conversation_rules.only_incoming && !incoming) {
    return { skipped: true, reason: "não incoming" };
  }
  if (manifest.conversation_rules.ignore_private && message.private) {
    return { skipped: true, reason: "privada" };
  }
  if (!conversationId || !messageId) return { skipped: true, reason: "ids ausentes" };

  const db = getDb();

  const [state] = await db
    .select()
    .from(conversationStates)
    .where(
      and(
        eq(conversationStates.grokbotId, manifest.grokbot.id),
        eq(conversationStates.conversationId, conversationId),
      ),
    )
    .limit(1);
  if (state?.botPaused) return { skipped: true, reason: "bot pausado" };

  const outbound = await getOutboundWebhook(manifest.grokbot.id);
  if (!outbound?.url || !outbound.authValue) {
    const msg =
      "Webhook de respostas não configurado — URL e chave no painel (Ligar o bot).";
    await writeActionLog({
      grokbotId: manifest.grokbot.id,
      conversationId,
      kind: "skip:no_outbound_webhook",
      payload: { inbox_id: inboxId, message_id: messageId },
    });
    await db
      .update(grokbots)
      .set({ lastError: msg, updatedAt: nowIso() })
      .where(eq(grokbots.id, manifest.grokbot.id));
    return { skipped: true, reason: "sem webhook de respostas" };
  }

  return relayMessageCreated(
    manifest,
    body,
    digest,
    message,
    inboxId,
    conversationId,
    messageId,
    outbound,
  );
}

async function relayMessageCreated(
  manifest: ManifestV1,
  body: Payload,
  digest: ReturnType<typeof digestMessageWebhook>,
  message: Payload,
  inboxId: number,
  conversationId: string,
  messageId: string,
  outbound: NonNullable<Awaited<ReturnType<typeof getOutboundWebhook>>>,
) {
  const db = getDb();
  const conversation = (body.conversation ?? nested(message, "conversation") ?? {}) as Payload;
  const sender = (nested(message, "sender") ??
    nested(body, "sender") ??
    nested(conversation, "meta", "sender") ??
    {}) as Payload;
  const contactIdRaw = sender.id != null ? Number(sender.id) : NaN;
  const contactId = Number.isFinite(contactIdRaw) ? contactIdRaw : null;
  const contactName = sender.name != null ? String(sender.name) : null;
  const audienceGate = await decideAudienceRelay(
    manifest.grokbot.id,
    conversationId,
    contactId,
  );
  if (!audienceGate.allow) {
    await writeActionLog({
      grokbotId: manifest.grokbot.id,
      conversationId,
      kind: "skip:audience_allowlist",
      payload: {
        reason: audienceGate.reason,
        contact_id: contactId,
      },
    });
    return { skipped: true, reason: audienceGate.reason };
  }

  const labelsFromBody = Array.isArray(conversation.labels)
    ? (conversation.labels as unknown[]).map(String)
    : [];
  const status = String(conversation.status ?? "open");
  if (!manifest.conversation_rules.statuses.includes(status)) {
    const inUnion = await isInActiveAudienceUnion(
      manifest.grokbot.id,
      conversationId,
      contactId,
    );
    if (!inUnion) {
      return { skipped: true, reason: `status ${status}` };
    }
  }

  const assign = await tryAutoAssignOnMessage(manifest, conversationId, conversation);
  const assigneeAfter =
    assign.assignee_id ?? assigneeIdFromConversation(conversation);
  let relayDecision = decideRelayByAssignee(manifest.conversation_rules, assigneeAfter);
  if (audienceGate.bypass_assignee) {
    relayDecision = {
      relay: true,
      reason: "público ativo — ignora filtro de assignee",
      assignee_id: assigneeAfter,
      bucket: "assigned_to_me",
    };
  }
  if (!relayDecision.relay) {
    await writeActionLog({
      grokbotId: manifest.grokbot.id,
      conversationId,
      kind: "skip:assignee_filter",
      payload: {
        reason: relayDecision.reason,
        assignee_id: relayDecision.assignee_id,
        bucket: relayDecision.bucket,
      },
    });
    return { skipped: true, reason: relayDecision.reason };
  }

  const relayContent = await resolveMessageRelayContent({
    grokbotId: manifest.grokbot.id,
    conversationId,
    message,
    webhookRoot: body,
  });
  if (!relayContent.ok) {
    await writeActionLog({
      grokbotId: manifest.grokbot.id,
      conversationId,
      kind: "skip:relay_content",
      payload: {
        reason: relayContent.reason,
        message_id: messageId,
        inbox_id: inboxId,
      },
    });
    return { skipped: true, reason: relayContent.reason };
  }

  const [claimed] = await db
    .insert(processedMessages)
    .values({
      id: crypto.randomUUID(),
      grokbotId: manifest.grokbot.id,
      messageId,
      conversationId,
      processedAt: nowIso(),
    })
    .onConflictDoNothing()
    .returning({ id: processedMessages.id });

  if (!claimed) {
    await writeActionLog({
      grokbotId: manifest.grokbot.id,
      conversationId,
      kind: "skip:idempotent",
      payload: {
        reason: "message_id já processado (replay ManyTalks ou job duplicado)",
        message_id: messageId,
        conversation_id: conversationId,
        inbox_id: inboxId,
        event: "message_created",
      },
    });
    return { skipped: true, reason: "idempotente" };
  }

  const contactNameResolved = sender.name != null ? String(sender.name) : null;
  const contactSnapshot = {
    conversationId,
    contactId,
    contactName: contactNameResolved,
    convStatus: status,
    kanbanStage: pickKanbanStage(conversation) ?? undefined,
    labels: labelsFromBody,
    inboxId,
    assigneeName: pickAssigneeName(conversation),
    assigneeId: assigneeAfter,
  };

  const crm = crmForBot(manifest.grokbot.id);
  const relayLead = await crm.prepareForEnvelope({
    conversationId,
    contactId,
    contactName: contactNameResolved,
    from: digest.from,
  });

  if (digest.from === "client" && relayCoalesceEnabled()) {
    const buffered = await bufferClientRelayForward({
      grokbotId: manifest.grokbot.id,
      conversationId,
      draft: {
        account_id: manifest.manytalks.account_id,
        inbox_id: inboxId,
        contact_id: contactId,
        contact_name: contactNameResolved,
        status,
        message_id: messageId,
        content: relayContent.content,
        message_ids: [messageId],
        assignee_id: assigneeAfter,
        auto_assigned: assign.assigned,
        relay_bucket: relayDecision.bucket,
        labels: labelsFromBody,
        contact_snapshot: contactSnapshot,
        inbound_media: relayContent.inbound_media,
      },
    });
    if (buffered.coalesced) {
      return { ok: true, coalesced: true, flush_at: buffered.flushAt };
    }
  }

  const envelope: OutboundEnvelope = {
    schema_version: "1.0",
    event: "message_created",
    grokbot_id: manifest.grokbot.id,
    manytalks: {
      account_id: manifest.manytalks.account_id,
      conversation_id: conversationId,
      inbox_id: inboxId,
      contact_id: contactId,
      contact_name: contactNameResolved,
      status,
      message_id: messageId,
      from: digest.from,
      content: relayContent.content,
      assignee_id: assigneeAfter,
      auto_assigned: assign.assigned,
      relay_bucket: relayDecision.bucket,
      ...(relayContent.inbound_media ? { inbound_media: relayContent.inbound_media } : {}),
    },
    labels: labelsFromBody,
    lead: relayLead,
    received_at: nowIso(),
  };
  const fwd = await completeRelayForward({
    grokbotId: manifest.grokbot.id,
    envelope,
    outbound: outbound as NonNullable<typeof outbound> & { url: string; authValue: string },
    contactSnapshot,
    relayContent: relayContent.content,
  });
  return { ok: fwd.ok, forwarded: true, status: fwd.status };
}

async function upsertPause(grokbotId: string, conversationId: string, reason: string) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(conversationStates)
    .where(
      and(
        eq(conversationStates.grokbotId, grokbotId),
        eq(conversationStates.conversationId, conversationId),
      ),
    )
    .limit(1);
  if (existing) {
    await db
      .update(conversationStates)
      .set({ botPaused: true, pauseReason: reason, updatedAt: nowIso() })
      .where(
        and(
          eq(conversationStates.grokbotId, grokbotId),
          eq(conversationStates.conversationId, conversationId),
        ),
      );
    await dropPendingBecausePaused(grokbotId, conversationId);
    return;
  }
  await db.insert(conversationStates).values({
    grokbotId,
    conversationId,
    botPaused: true,
    pauseReason: reason,
    updatedAt: nowIso(),
  });
  await dropPendingBecausePaused(grokbotId, conversationId);
}

export async function recordBotError(
  grokbotId: string,
  error: string,
  context?: { source?: string; conversationId?: string | null },
) {
  const { writeActionLog } = await import("@/lib/logs/write");
  await writeActionLog({
    grokbotId,
    conversationId: context?.conversationId ?? null,
    kind: "bot:error",
    payload: { error, source: context?.source ?? "job" },
  });
  await getDb()
    .update(grokbots)
    .set({ lastError: error, updatedAt: nowIso() })
    .where(eq(grokbots.id, grokbotId));
}