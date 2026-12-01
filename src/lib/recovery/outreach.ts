import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  grokbotsSecrets,
  recoveryCampaigns,
  recoveryCohortMembers,
} from "@/lib/db/schema";
import { loadPublishedManifest } from "@/lib/manifest/load-published";
import { writeActionLog } from "@/lib/logs/write";
import { createManytalksClient } from "@/lib/manytalks/client";
import { manytalksTokenFromEnc } from "@/lib/manytalks/token";
import { runStartConversation } from "@/lib/manytalks/conversation-lifecycle";
import { nowIso } from "@/lib/utils";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type OutreachSkipReason = "resolved" | "not_open_status";

/** Não reabre resolved — alinhado ao produto. */
export function shouldSkipProactiveForStatus(convStatus: string): OutreachSkipReason | null {
  const s = convStatus.toLowerCase();
  if (s === "resolved") return "resolved";
  if (s !== "open" && s !== "pending") return "not_open_status";
  return null;
}

export async function runRecoveryOutreach(campaignId: string, grokbotId: string) {
  const db = getDb();
  const [campaign] = await db
    .select()
    .from(recoveryCampaigns)
    .where(eq(recoveryCampaigns.id, campaignId))
    .limit(1);
  if (!campaign) throw new Error("Campanha não encontrada.");
  const template = campaign.firstMessageTemplate?.trim();
  if (!template) throw new Error("Defina a mensagem da 1ª abordagem antes de ativar.");

  const manifest = await loadPublishedManifest(grokbotId);
  if (!manifest) throw new Error("Publicar o manifest antes do outreach.");

  const [secrets] = await db
    .select()
    .from(grokbotsSecrets)
    .where(eq(grokbotsSecrets.grokbotId, grokbotId))
    .limit(1);
  const token = manytalksTokenFromEnc(secrets?.manytalksTokenEnc);
  if (!token) throw new Error("Token ManyTalks ausente.");

  const client = createManytalksClient({
    base: manifest.manytalks.base_url,
    accountId: manifest.manytalks.account_id,
    token,
  });

  const pending = await db
    .select()
    .from(recoveryCohortMembers)
    .where(
      and(
        eq(recoveryCohortMembers.campaignId, campaignId),
        eq(recoveryCohortMembers.memberStatus, "active"),
        eq(recoveryCohortMembers.proactiveStatus, "pending"),
      ),
    );

  for (const row of pending) {
    const skip = shouldSkipProactiveForStatus(row.convStatus);
    if (skip === "resolved") {
      await db
        .update(recoveryCohortMembers)
        .set({ proactiveStatus: "skipped_resolved" })
        .where(eq(recoveryCohortMembers.id, row.id));
      continue;
    }
    if (skip === "not_open_status") {
      await db
        .update(recoveryCohortMembers)
        .set({ proactiveStatus: "skipped_resolved" })
        .where(eq(recoveryCohortMembers.id, row.id));
      continue;
    }

    try {
      const inboxId =
        row.inboxId ?? manifest.manytalks.enabled_inbox_ids[0];
      if (!Number.isFinite(inboxId ?? NaN)) {
        throw new Error("inbox_id ausente no membro e no manifest.");
      }
      await runStartConversation(
        client,
        manifest,
        {
          contact_id: row.contactId ?? undefined,
          inbox_id: inboxId,
          first_message: template,
        },
        row.contactId ?? undefined,
      );
      const ts = nowIso();
      await db
        .update(recoveryCohortMembers)
        .set({ proactiveStatus: "sent", proactiveAt: ts })
        .where(eq(recoveryCohortMembers.id, row.id));
      await writeActionLog({
        grokbotId,
        conversationId: row.conversationId,
        kind: "recovery_outreach_sent",
        payload: { campaign_id: campaignId, inbox_id: inboxId },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await db
        .update(recoveryCohortMembers)
        .set({ proactiveStatus: "failed" })
        .where(eq(recoveryCohortMembers.id, row.id));
      await writeActionLog({
        grokbotId,
        conversationId: row.conversationId,
        kind: "recovery_outreach_error",
        payload: { campaign_id: campaignId, error: msg },
      });
    }
    await sleep(600);
  }
}