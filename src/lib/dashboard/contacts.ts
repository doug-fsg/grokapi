import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { conversationStates, domainEvents } from "@/lib/db/schema";
import { manytalksConversationUrl } from "@/lib/recovery/member-insights";
import { jsonParse } from "@/lib/utils";

export type DashboardContact = {
  conversationId: string;
  name: string;
  updatedAt: string;
  url: string;
};

export async function dashboardContacts(
  grokbotId: string,
  manytalksBase: string,
  accountId: number,
  limit = 20,
): Promise<DashboardContact[]> {
  const db = getDb();
  const states = await db
    .select()
    .from(conversationStates)
    .where(eq(conversationStates.grokbotId, grokbotId))
    .orderBy(desc(conversationStates.updatedAt))
    .limit(80);
  const events = await db
    .select()
    .from(domainEvents)
    .where(eq(domainEvents.grokbotId, grokbotId))
    .orderBy(desc(domainEvents.createdAt))
    .limit(200);

  const byConv = new Map<string, DashboardContact>();
  const touch = (conversationId: string, at: string, name: string | null) => {
    const id = conversationId.trim();
    if (!id) return;
    const prev = byConv.get(id);
    const label = name?.trim() || prev?.name || `Conversa ${id}`;
    const updatedAt = !prev || at > prev.updatedAt ? at : prev.updatedAt;
    const keepName = name?.trim() || (prev && !prev.name.startsWith("Conversa ") ? prev.name : label);
    byConv.set(id, {
      conversationId: id,
      name: keepName,
      updatedAt,
      url: manytalksConversationUrl(manytalksBase, accountId, id),
    });
  };

  for (const row of states) {
    touch(row.conversationId, row.updatedAt, row.contactName);
  }
  for (const event of events) {
    const payload = jsonParse<{ conversationId?: string }>(event.payloadJson, {});
    if (!payload.conversationId) continue;
    touch(String(payload.conversationId), event.createdAt, null);
  }

  return [...byConv.values()]
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .slice(0, limit);
}
