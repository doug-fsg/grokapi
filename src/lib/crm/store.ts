import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { crmLeadActions, crmLeads, grokbots } from "@/lib/db/schema";
import { nowIso } from "@/lib/utils";
import type {
  CrmLeadSnapshot,
  LogLeadActionInput,
  UpdateLeadInput,
} from "@/lib/crm/types";
import { crmLeadStale, crmSyncRecommended } from "@/lib/crm/sync-policy";

export function crmForBot(grokbotId: string) {
  const botId = grokbotId.trim();
  if (!botId) throw new Error("grokbot_id ausente.");
  return {
    touchFromMessage: (input: TouchFromMessageInput) => touchFromMessage(botId, input),
    loadByConversation: (conversationId: string) => loadByConversation(botId, conversationId),
    updateLead: (conversationId: string, patch: UpdateLeadInput) =>
      updateLead(botId, conversationId, patch),
    logAction: (conversationId: string, body: LogLeadActionInput) =>
      logAction(botId, conversationId, body),
    listLeads: (page: number, pageSize: number) => listLeads(botId, page, pageSize),
    listActions: (page: number, pageSize: number, leadId?: string | null) =>
      listActions(botId, page, pageSize, leadId),
    prepareForEnvelope: (input: TouchFromMessageInput) =>
      prepareForEnvelope(botId, input),
  };
}

async function prepareForEnvelope(grokbotId: string, input: TouchFromMessageInput) {
  await touchFromMessage(grokbotId, input);
  return loadByConversation(grokbotId, input.conversationId);
}

type TouchFromMessageInput = {
  conversationId: string;
  contactId: number | null;
  contactName: string | null;
  whatsapp?: string | null;
  from: "client" | "agent";
};

function toSnapshot(row: typeof crmLeads.$inferSelect): CrmLeadSnapshot {
  return {
    id: row.id,
    name: row.name,
    whatsapp: row.whatsapp,
    confidence: row.confidence,
    branch: row.branch,
    city: row.city,
    lead_type: row.leadType,
    status: row.status,
    temperature: row.temperature,
    first_contact_at: row.firstContactAt,
    conversation_id: row.conversationId,
    contact_id: row.contactId,
    followup_attempts: row.followupAttempts,
    next_followup_at: row.nextFollowupAt,
    last_interaction_at: row.lastInteractionAt,
    last_message_at: row.lastMessageAt,
    crm_updated_at: row.crmUpdatedAt,
    summary_notes: row.summaryNotes,
  };
}

export { crmLeadStale, crmSyncRecommended } from "@/lib/crm/sync-policy";

function snapshotFromRow(row: typeof crmLeads.$inferSelect): CrmLeadSnapshot {
  const staleInput = {
    lastMessageAt: row.lastMessageAt,
    crmUpdatedAt: row.crmUpdatedAt,
    lastMessageFrom: row.lastMessageFrom,
    summaryNotes: row.summaryNotes,
  };
  return {
    ...toSnapshot(row),
    crm_stale: crmLeadStale(staleInput),
    crm_sync_recommended: crmSyncRecommended(staleInput),
  };
}

async function ensureLead(
  grokbotId: string,
  conversationId: string,
  seed: {
    contactId: number | null;
    name: string | null;
    whatsapp: string | null;
  },
) {
  const conv = conversationId.trim();
  if (!conv || conv === "__no_conversation__") return null;
  const db = getDb();
  const [existing] = await db
    .select()
    .from(crmLeads)
    .where(and(eq(crmLeads.grokbotId, grokbotId), eq(crmLeads.conversationId, conv)))
    .limit(1);
  const at = nowIso();
  if (existing) {
    const patch: Partial<typeof crmLeads.$inferInsert> = {
      updatedAt: at,
    };
    if (seed.name && !existing.name) patch.name = seed.name;
    if (seed.whatsapp && !existing.whatsapp) patch.whatsapp = seed.whatsapp;
    if (seed.contactId != null && existing.contactId == null) patch.contactId = seed.contactId;
    await db
      .update(crmLeads)
      .set(patch)
      .where(eq(crmLeads.id, existing.id));
    return existing.id;
  }
  const id = crypto.randomUUID();
  await db.insert(crmLeads).values({
    id,
    grokbotId,
    name: seed.name,
    whatsapp: seed.whatsapp,
    conversationId: conv,
    contactId: seed.contactId,
    firstContactAt: at,
    lastInteractionAt: at,
    createdAt: at,
    updatedAt: at,
  });
  return id;
}

async function touchFromMessage(grokbotId: string, input: TouchFromMessageInput) {
  const leadId = await ensureLead(grokbotId, input.conversationId, {
    contactId: input.contactId,
    name: input.contactName,
    whatsapp: input.whatsapp ?? null,
  });
  if (!leadId) return;
  const at = nowIso();
  const from = input.from === "client" ? "client" : "agent";
  await getDb()
    .update(crmLeads)
    .set({
      lastMessageAt: at,
      lastMessageFrom: from,
      lastInteractionAt: at,
      updatedAt: at,
    })
    .where(eq(crmLeads.id, leadId));
}

async function loadByConversation(
  grokbotId: string,
  conversationId: string,
): Promise<CrmLeadSnapshot | null> {
  const conv = conversationId.trim();
  if (!conv) return null;
  const [row] = await getDb()
    .select()
    .from(crmLeads)
    .where(and(eq(crmLeads.grokbotId, grokbotId), eq(crmLeads.conversationId, conv)))
    .limit(1);
  return row ? snapshotFromRow(row) : null;
}

async function loadLeadRow(grokbotId: string, conversationId: string) {
  const conv = conversationId.trim();
  if (!conv || conv === "__no_conversation__") {
    throw new Error("conversation_id desta conta é obrigatório.");
  }
  let [row] = await getDb()
    .select()
    .from(crmLeads)
    .where(and(eq(crmLeads.grokbotId, grokbotId), eq(crmLeads.conversationId, conv)))
    .limit(1);
  if (!row) {
    await ensureLead(grokbotId, conv, { contactId: null, name: null, whatsapp: null });
    [row] = await getDb()
      .select()
      .from(crmLeads)
      .where(and(eq(crmLeads.grokbotId, grokbotId), eq(crmLeads.conversationId, conv)))
      .limit(1);
  }
  if (!row) throw new Error("Não foi possível criar lead para esta conversa.");
  return row;
}

async function updateLead(grokbotId: string, conversationId: string, patch: UpdateLeadInput) {
  const row = await loadLeadRow(grokbotId, conversationId);
  const at = nowIso();
  const next: Partial<typeof crmLeads.$inferInsert> = {
    updatedAt: at,
    lastInteractionAt: at,
    crmUpdatedAt: at,
  };
  if (patch.name !== undefined) next.name = patch.name.trim() || null;
  if (patch.whatsapp !== undefined) next.whatsapp = patch.whatsapp.trim() || null;
  if (patch.confidence !== undefined) next.confidence = patch.confidence.trim() || null;
  if (patch.branch !== undefined) next.branch = patch.branch.trim() || null;
  if (patch.city !== undefined) next.city = patch.city.trim() || null;
  if (patch.lead_type !== undefined) next.leadType = patch.lead_type.trim() || null;
  if (patch.status !== undefined) next.status = patch.status.trim() || null;
  if (patch.temperature !== undefined) next.temperature = patch.temperature.trim() || null;
  if (patch.next_followup_at !== undefined) {
    next.nextFollowupAt = patch.next_followup_at ? String(patch.next_followup_at).trim() : null;
  }
  if (patch.summary_notes !== undefined) next.summaryNotes = patch.summary_notes.trim() || null;
  await getDb().update(crmLeads).set(next).where(eq(crmLeads.id, row.id));
  const updated = await loadByConversation(grokbotId, conversationId);
  return updated;
}

async function logAction(grokbotId: string, conversationId: string, body: LogLeadActionInput) {
  if (!body.what_done?.trim()) throw new Error("log_lead_action exige what_done.");
  const row = await loadLeadRow(grokbotId, conversationId);
  const at = nowIso();
  const actionId = crypto.randomUUID();
  const markers = Array.isArray(body.markers)
    ? body.markers.map((m) => String(m).trim()).filter(Boolean)
    : [];
  const countAttempt =
    body.count_followup_attempt === true ||
    /follow/i.test(body.tipo) ||
    body.tipo === "retomada";
  const leadPatch: Partial<typeof crmLeads.$inferInsert> = {
    updatedAt: at,
    lastInteractionAt: at,
    crmUpdatedAt: at,
  };
  if (body.next_step?.trim()) {
    /* próximo passo fica na ação; opcionalmente espelha no lead via update_lead */
  }
  if (countAttempt) {
    leadPatch.followupAttempts = row.followupAttempts + 1;
  }
  if (body.outcome?.trim()) {
    leadPatch.summaryNotes = [row.summaryNotes, body.outcome.trim()].filter(Boolean).join(" · ").slice(0, 4000);
  }
  await getDb()
    .insert(crmLeadActions)
    .values({
      id: actionId,
      grokbotId,
      leadId: row.id,
      actionAt: at,
      tipo: body.tipo.trim() || "outro",
      conversationId: row.conversationId,
      leadName: row.name,
      initiatedBy: String(body.initiated_by || "bot").trim() || "bot",
      whatDone: body.what_done.trim(),
      outcome: body.outcome?.trim() || null,
      nextStep: body.next_step?.trim() || null,
      markersJson: JSON.stringify(markers),
    });
  await getDb().update(crmLeads).set(leadPatch).where(eq(crmLeads.id, row.id));
  return { ok: true, action_id: actionId, lead_id: row.id };
}

async function listLeads(grokbotId: string, page: number, pageSize: number) {
  const db = getDb();
  const offset = Math.max(0, (Math.max(1, page) - 1) * pageSize);
  const limit = Math.min(100, Math.max(1, pageSize));
  const [countRow] = await db
    .select({ n: sql<number>`count(*)` })
    .from(crmLeads)
    .where(eq(crmLeads.grokbotId, grokbotId));
  const total = Number(countRow?.n ?? 0);
  const rows = await db
    .select()
    .from(crmLeads)
    .where(eq(crmLeads.grokbotId, grokbotId))
    .orderBy(desc(crmLeads.lastInteractionAt))
    .limit(limit)
    .offset(offset);
  return { total, items: rows.map(toSnapshot) };
}

export async function listLeadsGlobal(input: {
  grokbotIds: string[];
  page: number;
  pageSize: number;
  conversationId?: string;
}) {
  if (!input.grokbotIds.length) return { total: 0, items: [] as CrmLeadSnapshot[] };
  const db = getDb();
  const offset = Math.max(0, (Math.max(1, input.page) - 1) * input.pageSize);
  const limit = Math.min(100, Math.max(1, input.pageSize));
  const conv = input.conversationId?.trim();
  const baseWhere = conv
    ? and(inArray(crmLeads.grokbotId, input.grokbotIds), eq(crmLeads.conversationId, conv))
    : inArray(crmLeads.grokbotId, input.grokbotIds);
  const [countRow] = await db
    .select({ n: sql<number>`count(*)` })
    .from(crmLeads)
    .where(baseWhere);
  const total = Number(countRow?.n ?? 0);
  const rows = await db
    .select({
      lead: crmLeads,
      botName: grokbots.name,
    })
    .from(crmLeads)
    .leftJoin(grokbots, eq(crmLeads.grokbotId, grokbots.id))
    .where(baseWhere)
    .orderBy(desc(crmLeads.lastInteractionAt))
    .limit(limit)
    .offset(offset);
  const items = rows.map((r) => ({
    ...snapshotFromRow(r.lead),
    grokbot_id: r.lead.grokbotId,
    bot_name: r.botName,
  }));
  return { total, items };
}

export async function listActionsGlobal(input: {
  grokbotIds: string[];
  page: number;
  pageSize: number;
  conversationId?: string;
}) {
  if (!input.grokbotIds.length) return { total: 0, items: [] as CrmActionRow[] };
  const db = getDb();
  const offset = Math.max(0, (Math.max(1, input.page) - 1) * input.pageSize);
  const limit = Math.min(100, Math.max(1, input.pageSize));
  const conv = input.conversationId?.trim();
  const baseWhere = conv
    ? and(inArray(crmLeadActions.grokbotId, input.grokbotIds), eq(crmLeadActions.conversationId, conv))
    : inArray(crmLeadActions.grokbotId, input.grokbotIds);
  const [countRow] = await db
    .select({ n: sql<number>`count(*)` })
    .from(crmLeadActions)
    .where(baseWhere);
  const total = Number(countRow?.n ?? 0);
  const rows = await db
    .select()
    .from(crmLeadActions)
    .where(baseWhere)
    .orderBy(desc(crmLeadActions.actionAt))
    .limit(limit)
    .offset(offset);
  const items: CrmActionRow[] = rows.map((r) => {
    const { date, time } = splitDateTime(r.actionAt);
    let markers: string[] = [];
    try {
      const parsed = JSON.parse(r.markersJson) as unknown;
      if (Array.isArray(parsed)) markers = parsed.map(String);
    } catch {
      markers = [];
    }
    return {
      id: r.id,
      action_at: r.actionAt,
      date,
      time,
      tipo: r.tipo,
      lead_id: r.leadId,
      lead_name: r.leadName,
      conversation_id: r.conversationId,
      initiated_by: r.initiatedBy,
      what_done: r.whatDone,
      outcome: r.outcome,
      next_step: r.nextStep,
      markers,
      grokbot_id: r.grokbotId,
    };
  });
  return { total, items };
}

export type CrmActionRow = {
  id: string;
  action_at: string;
  date: string;
  time: string;
  tipo: string;
  lead_id: string;
  lead_name: string | null;
  conversation_id: string;
  initiated_by: string;
  what_done: string;
  outcome: string | null;
  next_step: string | null;
  markers: string[];
  grokbot_id?: string;
};

function splitDateTime(iso: string): { date: string; time: string } {
  const d = iso.slice(0, 10);
  const t = iso.length >= 19 ? iso.slice(11, 19) : iso.slice(11) || "—";
  return { date: d || "—", time: t || "—" };
}

async function listActions(
  grokbotId: string,
  page: number,
  pageSize: number,
  leadId?: string | null,
) {
  const db = getDb();
  const offset = Math.max(0, (Math.max(1, page) - 1) * pageSize);
  const limit = Math.min(100, Math.max(1, pageSize));
  const where = leadId
    ? and(eq(crmLeadActions.grokbotId, grokbotId), eq(crmLeadActions.leadId, leadId))
    : eq(crmLeadActions.grokbotId, grokbotId);
  const [countRow] = await db
    .select({ n: sql<number>`count(*)` })
    .from(crmLeadActions)
    .where(where);
  const total = Number(countRow?.n ?? 0);
  const rows = await db
    .select()
    .from(crmLeadActions)
    .where(where)
    .orderBy(desc(crmLeadActions.actionAt))
    .limit(limit)
    .offset(offset);
  const items: CrmActionRow[] = rows.map((r) => {
    const { date, time } = splitDateTime(r.actionAt);
    let markers: string[] = [];
    try {
      const parsed = JSON.parse(r.markersJson) as unknown;
      if (Array.isArray(parsed)) markers = parsed.map(String);
    } catch {
      markers = [];
    }
    return {
      id: r.id,
      action_at: r.actionAt,
      date,
      time,
      tipo: r.tipo,
      lead_id: r.leadId,
      lead_name: r.leadName,
      conversation_id: r.conversationId,
      initiated_by: r.initiatedBy,
      what_done: r.whatDone,
      outcome: r.outcome,
      next_step: r.nextStep,
      markers,
    };
  });
  return { total, items };
}