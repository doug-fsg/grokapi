import { and, eq, lte, lt, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { conversationStates, pendingRelayTurns } from "@/lib/db/schema";
import { writeActionLog } from "@/lib/logs/write";
import { notifyOutboundIfConfigured } from "@/lib/runtime/outbound-notify";
import {
  REPLY_OVERDUE_BATCH,
  REPLY_OVERDUE_INSTRUCTION,
  REPLY_OVERDUE_MAX,
  firstNudgeAt,
  scheduleAfterNudge,
} from "@/lib/runtime/reply-overdue-config";
import { nowIso } from "@/lib/utils";

export async function openPendingTurn(input: {
  grokbotId: string;
  conversationId: string;
  messageId: string;
  contactId: number | null;
  contactName: string | null;
  inboxId: number;
  content: string;
  forwardedAt?: string;
}) {
  const db = getDb();
  const forwardedAt = input.forwardedAt ?? nowIso();
  const id = crypto.randomUUID();
  await db.insert(pendingRelayTurns).values({
    id,
    grokbotId: input.grokbotId,
    conversationId: input.conversationId,
    inboundMessageId: input.messageId,
    contactId: input.contactId,
    contactName: input.contactName,
    inboxId: input.inboxId,
    contentPreview: input.content.slice(0, 200),
    forwardedAt,
    status: "pending",
    nudgeCount: 0,
    nextNudgeAt: firstNudgeAt(Date.parse(forwardedAt)),
  });
  await db
    .update(pendingRelayTurns)
    .set({ status: "superseded" })
    .where(
      and(
        eq(pendingRelayTurns.grokbotId, input.grokbotId),
        eq(pendingRelayTurns.conversationId, input.conversationId),
        eq(pendingRelayTurns.status, "pending"),
        ne(pendingRelayTurns.id, id),
      ),
    );
  return id;
}

export async function resolvePendingTurn(
  grokbotId: string,
  conversationId: string,
  reason: string,
) {
  const db = getDb();
  const updated = await db
    .update(pendingRelayTurns)
    .set({ status: "replied" })
    .where(
      and(
        eq(pendingRelayTurns.grokbotId, grokbotId),
        eq(pendingRelayTurns.conversationId, conversationId),
        eq(pendingRelayTurns.status, "pending"),
      ),
    )
    .returning({ id: pendingRelayTurns.id });
  if (updated.length && reason === "agent_replied") {
    await writeActionLog({
      grokbotId,
      conversationId,
      kind: "nudge:resolved",
      payload: { reason },
    });
  }
  return updated.length;
}

export async function dropPendingBecausePaused(grokbotId: string, conversationId: string) {
  const db = getDb();
  const updated = await db
    .update(pendingRelayTurns)
    .set({ status: "superseded" })
    .where(
      and(
        eq(pendingRelayTurns.grokbotId, grokbotId),
        eq(pendingRelayTurns.conversationId, conversationId),
        eq(pendingRelayTurns.status, "pending"),
      ),
    )
    .returning({ id: pendingRelayTurns.id });
  if (updated.length) {
    await writeActionLog({
      grokbotId,
      conversationId,
      kind: "nudge:bot_paused",
      payload: { closed: updated.length },
    });
  }
  return updated.length;
}

export async function runReplyOverdueScan(nowMs = Date.now()) {
  const db = getDb();
  const now = new Date(nowMs).toISOString();
  const due = await db
    .select()
    .from(pendingRelayTurns)
    .where(
      and(
        eq(pendingRelayTurns.status, "pending"),
        lte(pendingRelayTurns.nextNudgeAt, now),
        lt(pendingRelayTurns.nudgeCount, REPLY_OVERDUE_MAX),
      ),
    )
    .limit(REPLY_OVERDUE_BATCH);

  let sent = 0;
  for (const row of due) {
    const [fresh] = await db
      .select()
      .from(pendingRelayTurns)
      .where(eq(pendingRelayTurns.id, row.id))
      .limit(1);
    if (!fresh || fresh.status !== "pending") continue;

    const [state] = await db
      .select({ botPaused: conversationStates.botPaused })
      .from(conversationStates)
      .where(
        and(
          eq(conversationStates.grokbotId, fresh.grokbotId),
          eq(conversationStates.conversationId, fresh.conversationId),
        ),
      )
      .limit(1);
    if (state?.botPaused) {
      await dropPendingBecausePaused(fresh.grokbotId, fresh.conversationId);
      continue;
    }

    const claimed = await db
      .update(pendingRelayTurns)
      .set({ nudgeCount: fresh.nudgeCount + 1, lastNudgeAt: now })
      .where(
        and(
          eq(pendingRelayTurns.id, fresh.id),
          eq(pendingRelayTurns.status, "pending"),
          eq(pendingRelayTurns.nudgeCount, fresh.nudgeCount),
        ),
      )
      .returning({ nudgeCount: pendingRelayTurns.nudgeCount });
    if (!claimed[0]) continue;

    const number = claimed[0].nudgeCount;
    let relay: Awaited<ReturnType<typeof notifyOutboundIfConfigured>> = { sent: false };
    let relayThrew = false;
    try {
      relay = await notifyOutboundIfConfigured(fresh.grokbotId, "reply_overdue", {
        manytalks: {
          conversation_id: fresh.conversationId,
          message_id: fresh.inboundMessageId,
          contact_id: fresh.contactId,
          contact_name: fresh.contactName,
          inbox_id: fresh.inboxId,
          content_preview: fresh.contentPreview,
          forwarded_at: fresh.forwardedAt,
        },
        nudge: { number, max: REPLY_OVERDUE_MAX },
        instruction: REPLY_OVERDUE_INSTRUCTION,
      });
    } catch (err) {
      relayThrew = true;
      relay = { sent: true, relay: { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) } };
    }

    const schedule = scheduleAfterNudge(number, nowMs);
    const stillPending = await db
      .update(pendingRelayTurns)
      .set({
        status: schedule.status,
        nextNudgeAt: schedule.nextNudgeAt,
      })
      .where(and(eq(pendingRelayTurns.id, fresh.id), eq(pendingRelayTurns.status, "pending")))
      .returning({ id: pendingRelayTurns.id });
    if (!stillPending.length) continue;
    if (schedule.status === "exhausted") {
      await writeActionLog({
        grokbotId: fresh.grokbotId,
        conversationId: fresh.conversationId,
        kind: "nudge:exhausted",
        payload: { message_id: fresh.inboundMessageId },
      });
    }

    if (relayThrew || !relay.sent || !relay.relay?.ok) {
      await writeActionLog({
        grokbotId: fresh.grokbotId,
        conversationId: fresh.conversationId,
        kind: "nudge:relay_error",
        payload: {
          message_id: fresh.inboundMessageId,
          number,
          error: relay.relay?.error ?? "sem webhook",
        },
      });
    } else {
      sent += 1;
      await writeActionLog({
        grokbotId: fresh.grokbotId,
        conversationId: fresh.conversationId,
        kind: "nudge:reply_overdue",
        payload: { message_id: fresh.inboundMessageId, number, max: REPLY_OVERDUE_MAX },
      });
    }
  }
  return { scanned: due.length, sent };
}
