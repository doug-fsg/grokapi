import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbots, grokbotsSecrets, grokbotRelayAllowlist } from "@/lib/db/schema";
import { createManytalksClient } from "@/lib/manytalks/client";
import { manytalksTokenFromEnc } from "@/lib/manytalks/token";
import { pickContactName } from "@/lib/patterns/listing";
import { pickContactId } from "@/lib/recovery/conv-meta";
import { nowIso } from "@/lib/utils";

export type RelayAllowlistRow = {
  id: string;
  conversation_id: string;
  contact_id: number | null;
  label: string | null;
  note: string | null;
  created_at: string;
};

export async function listRelayAllowlist(grokbotId: string): Promise<RelayAllowlistRow[]> {
  const rows = await getDb()
    .select()
    .from(grokbotRelayAllowlist)
    .where(eq(grokbotRelayAllowlist.grokbotId, grokbotId))
    .orderBy(desc(grokbotRelayAllowlist.createdAt));
  return rows.map((r) => ({
    id: r.id,
    conversation_id: r.conversationId,
    contact_id: r.contactId,
    label: r.label,
    note: r.note,
    created_at: r.createdAt,
  }));
}

export async function resolveContactIdForConversation(
  grokbotId: string,
  displayId: string,
): Promise<{ contactId: number | null; contactName: string | null }> {
  const db = getDb();
  const [bot] = await db.select().from(grokbots).where(eq(grokbots.id, grokbotId)).limit(1);
  if (!bot) return { contactId: null, contactName: null };
  const [secrets] = await db
    .select()
    .from(grokbotsSecrets)
    .where(eq(grokbotsSecrets.grokbotId, grokbotId))
    .limit(1);
  const token = manytalksTokenFromEnc(secrets?.manytalksTokenEnc);
  if (!token) return { contactId: null, contactName: null };

  try {
    const client = createManytalksClient({
      base: bot.manytalksBase,
      accountId: bot.manytalksAccountId,
      token,
    });
    const conv = await client.getConversation(displayId);
    const contactId = pickContactId(conv);
    const contactName = pickContactName(conv, displayId);
    return { contactId, contactName };
  } catch {
    return { contactId: null, contactName: null };
  }
}

export async function addRelayAllowlistEntry(
  grokbotId: string,
  input: {
    conversationId: string;
    contactId?: number | null;
    label?: string | null;
    note?: string | null;
  },
) {
  const conversationId = String(input.conversationId).trim();
  if (!conversationId) throw new Error("Informe o ID da conversa (display_id).");

  let contactId = input.contactId ?? null;
  let autoLabel = input.label?.trim() || null;
  if (contactId == null) {
    const resolved = await resolveContactIdForConversation(grokbotId, conversationId);
    contactId = resolved.contactId;
    if (!autoLabel && resolved.contactName) autoLabel = resolved.contactName;
  }

  const db = getDb();
  const [existingConv] = await db
    .select()
    .from(grokbotRelayAllowlist)
    .where(
      and(
        eq(grokbotRelayAllowlist.grokbotId, grokbotId),
        eq(grokbotRelayAllowlist.conversationId, conversationId),
      ),
    )
    .limit(1);

  if (existingConv) {
    await db
      .update(grokbotRelayAllowlist)
      .set({
        contactId: contactId ?? existingConv.contactId,
        label: autoLabel || existingConv.label,
        note: input.note?.trim() || existingConv.note,
      })
      .where(eq(grokbotRelayAllowlist.id, existingConv.id));
    return existingConv.id;
  }

  if (contactId != null) {
    const [existingContact] = await db
      .select()
      .from(grokbotRelayAllowlist)
      .where(
        and(
          eq(grokbotRelayAllowlist.grokbotId, grokbotId),
          eq(grokbotRelayAllowlist.contactId, contactId),
        ),
      )
      .limit(1);
    if (existingContact) {
      await db
        .update(grokbotRelayAllowlist)
        .set({
          conversationId,
          label: autoLabel || existingContact.label,
          note: input.note?.trim() || existingContact.note,
        })
        .where(eq(grokbotRelayAllowlist.id, existingContact.id));
      return existingContact.id;
    }
  }

  const ts = nowIso();
  const id = crypto.randomUUID();
  await db.insert(grokbotRelayAllowlist).values({
    id,
    grokbotId,
    conversationId,
    contactId,
    label: autoLabel,
    note: input.note?.trim() || null,
    createdAt: ts,
  });
  return id;
}

export async function removeRelayAllowlistEntry(grokbotId: string, entryId: string) {
  await getDb()
    .delete(grokbotRelayAllowlist)
    .where(
      and(eq(grokbotRelayAllowlist.id, entryId), eq(grokbotRelayAllowlist.grokbotId, grokbotId)),
    );
}

export async function isInRelayAllowlist(
  grokbotId: string,
  conversationId: string,
  contactId: number | null,
): Promise<boolean> {
  const db = getDb();
  const [byConv] = await db
    .select({ id: grokbotRelayAllowlist.id })
    .from(grokbotRelayAllowlist)
    .where(
      and(
        eq(grokbotRelayAllowlist.grokbotId, grokbotId),
        eq(grokbotRelayAllowlist.conversationId, conversationId),
      ),
    )
    .limit(1);
  if (byConv) return true;

  if (contactId == null) return false;

  const [byContact] = await db
    .select({ id: grokbotRelayAllowlist.id })
    .from(grokbotRelayAllowlist)
    .where(
      and(
        eq(grokbotRelayAllowlist.grokbotId, grokbotId),
        eq(grokbotRelayAllowlist.contactId, contactId),
      ),
    )
    .limit(1);
  return Boolean(byContact);
}