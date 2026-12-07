import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { conversationStates } from "@/lib/db/schema";
import { nowIso } from "@/lib/utils";

export type ConversationSnapshot = {
  contactId?: number | null;
  contactName?: string | null;
  convStatus?: string | null;
  kanbanStage?: string | null;
  labels?: string[];
  inboxId?: number | null;
  assigneeName?: string | null;
  assigneeId?: number | null;
};

/** Atualiza snapshot da conversa (dashboard = só quem o assistente atendeu). */
export async function rememberConversationContact(
  input: {
    grokbotId: string;
    conversationId: string;
  } & ConversationSnapshot,
) {
  const conversationId = input.conversationId.trim();
  if (!conversationId) return;
  const name = input.contactName?.trim() || null;
  const labels =
    input.labels?.map((l) => String(l).trim()).filter(Boolean) ?? null;
  const db = getDb();
  const [existing] = await db
    .select()
    .from(conversationStates)
    .where(
      and(
        eq(conversationStates.grokbotId, input.grokbotId),
        eq(conversationStates.conversationId, conversationId),
      ),
    )
    .limit(1);
  const at = nowIso();
  const patch = {
    updatedAt: at,
    ...(name ? { contactName: name } : {}),
    ...(input.contactId != null ? { contactId: input.contactId } : {}),
    ...(input.convStatus ? { convStatus: input.convStatus.toLowerCase() } : {}),
    ...(input.kanbanStage ? { kanbanStage: input.kanbanStage } : {}),
    ...(labels ? { labelsJson: JSON.stringify(labels) } : {}),
    ...(input.inboxId != null ? { inboxId: input.inboxId } : {}),
    ...(input.assigneeName ? { assigneeName: input.assigneeName } : {}),
    ...(input.assigneeId != null ? { assigneeId: input.assigneeId } : {}),
  };
  if (existing) {
    await db
      .update(conversationStates)
      .set(patch)
      .where(
        and(
          eq(conversationStates.grokbotId, input.grokbotId),
          eq(conversationStates.conversationId, conversationId),
        ),
      );
    return;
  }
  await db.insert(conversationStates).values({
    grokbotId: input.grokbotId,
    conversationId,
    contactId: input.contactId ?? null,
    contactName: name,
    convStatus: input.convStatus?.toLowerCase() ?? null,
    kanbanStage: input.kanbanStage ?? null,
    labelsJson: JSON.stringify(labels ?? []),
    inboxId: input.inboxId ?? null,
    assigneeName: input.assigneeName ?? null,
    assigneeId: input.assigneeId ?? null,
    botPaused: false,
    updatedAt: at,
  });
}