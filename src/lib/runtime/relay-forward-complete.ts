import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { domainEvents, grokbots } from "@/lib/db/schema";
import { openPendingTurn } from "@/lib/runtime/pending-relay-turn";
import {
  forwardToOutboundWebhook,
  type OutboundEnvelope,
  type OutboundWebhookConfig,
} from "@/lib/runtime/outbound-forward";
import { rememberConversationContact } from "@/lib/runtime/remember-contact";
import { nowIso } from "@/lib/utils";

export async function completeRelayForward(input: {
  grokbotId: string;
  envelope: OutboundEnvelope;
  outbound: NonNullable<OutboundWebhookConfig> & { url: string; authValue: string };
  contactSnapshot: {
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
  relayContent: string;
}) {
  const db = getDb();
  const fwd = await forwardToOutboundWebhook({
    grokbotId: input.grokbotId,
    url: input.outbound.url,
    authHeader: input.outbound.authHeader,
    authValue: input.outbound.authValue,
    envelope: input.envelope,
  });
  const { conversationId } = input.contactSnapshot;
  await db.insert(domainEvents).values({
    id: crypto.randomUUID(),
    grokbotId: input.grokbotId,
    type: "message_forwarded",
    payloadJson: JSON.stringify({
      conversationId,
      ok: fwd.ok,
      status: fwd.status,
    }),
    createdAt: nowIso(),
  });
  if (fwd.ok && input.envelope.manytalks.from === "client") {
    await openPendingTurn({
      grokbotId: input.grokbotId,
      conversationId,
      messageId: input.envelope.manytalks.message_id,
      contactId: input.contactSnapshot.contactId,
      contactName: input.contactSnapshot.contactName,
      inboxId: input.envelope.manytalks.inbox_id,
      content: input.relayContent,
    });
  }
  await rememberConversationContact({
    grokbotId: input.grokbotId,
    conversationId,
    contactId: input.contactSnapshot.contactId,
    contactName: input.contactSnapshot.contactName,
    convStatus: input.contactSnapshot.convStatus,
    kanbanStage: input.contactSnapshot.kanbanStage,
    labels: input.contactSnapshot.labels,
    inboxId: input.contactSnapshot.inboxId,
    assigneeName: input.contactSnapshot.assigneeName,
    assigneeId: input.contactSnapshot.assigneeId,
  });
  await db
    .update(grokbots)
    .set({
      lastHealthAt: nowIso(),
      lastError: fwd.ok
        ? null
        : fwd.error
          ? `forward outbound: ${fwd.error}`
          : `forward outbound HTTP ${fwd.status}`,
      updatedAt: nowIso(),
    })
    .where(eq(grokbots.id, input.grokbotId));
  return fwd;
}