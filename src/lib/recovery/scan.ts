import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbots, grokbotsInboxes, grokbotsSecrets, recoveryCampaigns } from "@/lib/db/schema";
import { createManytalksClient } from "@/lib/manytalks/client";
import { manytalksTokenFromEnc } from "@/lib/manytalks/token";
import {
  listConversationsMatching,
  pickContactName,
  pickDisplayId,
  pickKanbanStage,
} from "@/lib/patterns/listing";
import { loadRecentPublicMessages, messageLine } from "@/lib/patterns/corpus";
import { evaluateRecoveryOpportunity } from "@/lib/recovery/heuristic";
import { applyCohortMembers } from "@/lib/recovery/campaign-store";
import {
  conversationLabels,
  convStatusOf,
  matchesLoseCrm,
  matchesWin,
  pickContactId,
  pickInboxId,
} from "@/lib/recovery/conv-meta";
import type { RecoveryFilters, RecoveryPreviewMember } from "@/lib/recovery/filters";
import { recoveryFiltersLabel } from "@/lib/recovery/filters";
import { buildRecoveryInsights } from "@/lib/recovery/member-insights";
import { typicalMinutesForRecovery } from "@/lib/recovery/scan-progress";
import {
  clearRecoveryScanProgress,
  writeRecoveryScanProgress,
} from "@/lib/recovery/write-scan-progress";
import { nowIso } from "@/lib/utils";

const RECOVERY_MSG_CAP = 45;
const RECOVERY_MSG_PAGES = 4;

export async function runRecoveryCohortScan(
  grokbotId: string,
  campaignId: string,
  filters: RecoveryFilters,
  mergePolicy: "replace" | "merge",
  opts?: { excludeConversationIds?: string[] },
) {
  const exclude = new Set(opts?.excludeConversationIds ?? []);
  const db = getDb();
  const [bot] = await db.select().from(grokbots).where(eq(grokbots.id, grokbotId)).limit(1);
  if (!bot) throw new Error("Bot não encontrado.");

  const [secrets] = await db
    .select()
    .from(grokbotsSecrets)
    .where(eq(grokbotsSecrets.grokbotId, grokbotId))
    .limit(1);
  const token = manytalksTokenFromEnc(secrets?.manytalksTokenEnc);
  if (!token) throw new Error("Token ManyTalks ausente.");

  const startedAt = nowIso();
  const typicalMinutes = typicalMinutesForRecovery(filters.useHeuristic, filters.maxConversations);

  await db
    .update(recoveryCampaigns)
    .set({
      scanStatus: "running",
      scanError: null,
      filtersJson: JSON.stringify(filters),
      mergePolicy,
      updatedAt: startedAt,
    })
    .where(eq(recoveryCampaigns.id, campaignId));

  await writeRecoveryScanProgress(
    campaignId,
    {
      phase: "listing",
      label: "Listando conversas no ManyTalks…",
      startedAt,
      typicalMinutes,
      conversationsTarget: filters.maxConversations,
    },
    { force: true },
  );

  try {
    const client = createManytalksClient({
      base: bot.manytalksBase,
      accountId: bot.manytalksAccountId,
      token,
    });

    const botInboxes = await db
      .select({ inboxId: grokbotsInboxes.inboxId })
      .from(grokbotsInboxes)
      .where(eq(grokbotsInboxes.grokbotId, grokbotId));
    const allowedInboxIds = new Set(botInboxes.map((i) => i.inboxId));

    const resolvedInboxBug =
      filters.status === "resolved" && filters.inboxId != null;

    const listCap = filters.useHeuristic
      ? Math.min(
          Math.max(filters.maxConversations * 20, 400) + exclude.size + 50,
          2000,
        )
      : Math.min(
          Math.max(filters.maxConversations * 6, filters.maxConversations + exclude.size) + 50,
          2000,
        );
    const pool = await listConversationsMatching({
      client,
      status: filters.status,
      inboxId: filters.inboxId,
      labels: filters.listLabels,
      allowedInboxIds,
      max: listCap,
      whatsappOnly: filters.whatsappOnly,
      resolvedInboxBug,
    });

    const crmConfigured = filters.loseLabels.length > 0 || filters.loseStages.length > 0;
    const candidates: Record<string, unknown>[] = [];

    for (const conv of pool) {
      if (matchesWin(conv, filters.winLabels, filters.winStages)) continue;
      if (crmConfigured && !matchesLoseCrm(conv, filters.loseLabels, filters.loseStages, filters.crmMatch)) {
        continue;
      }
      candidates.push(conv);
    }

    const analyzeTotal = filters.useHeuristic
      ? Math.min(
          candidates.length,
          Math.max(filters.maxConversations * 25, 350),
        )
      : candidates.length;
    const scored: { member: RecoveryPreviewMember; score: number }[] = [];

    await writeRecoveryScanProgress(
      campaignId,
      {
        phase: "analyzing",
        label: filters.useHeuristic
          ? "Analisando mensagens das conversas…"
          : "Aplicando filtros de CRM e limite…",
        startedAt,
        typicalMinutes,
        conversationsTarget: filters.maxConversations,
        conversationsListed: pool.length,
        conversationsAnalyzed: 0,
        conversationsAnalyzeTotal: analyzeTotal,
        membersFound: 0,
      },
      { force: true },
    );

    let analyzed = 0;
    for (let i = 0; i < candidates.length; i++) {
      if (analyzed >= analyzeTotal) break;
      const conv = candidates[i]!;
      analyzed += 1;
      const displayId = pickDisplayId(conv);
      if (!displayId) continue;
      if (exclude.has(displayId)) continue;

      let lostOpportunity = true;
      let outcome = "indefinido";
      let how = crmConfigured ? "crm" : "—";
      let hadProposal = false;
      let lastClientSnippet: string | null = null;

      let remarketingScore = 0;

      if (filters.useHeuristic) {
        const msgs = await loadRecentPublicMessages(
          client,
          displayId,
          RECOVERY_MSG_CAP,
          RECOVERY_MSG_PAGES,
        );
        const lines = msgs.map((m) => messageLine(m)).filter((l): l is string => Boolean(l));
        if (!lines.length) continue;

        const clientLines = lines.filter((l) => l.startsWith("cliente:"));
        const lastClient = clientLines[clientLines.length - 1];
        if (lastClient) {
          lastClientSnippet = lastClient.replace(/^cliente:\s*/i, "").trim().slice(0, 160) || null;
        }
        const lastMsg = msgs[msgs.length - 1];
        const lastLine = lastMsg ? messageLine(lastMsg) : null;
        const lastFrom = lastLine?.startsWith("cliente:") ? "cliente" : lastLine ? "agente" : null;
        const convStatus = convStatusOf(conv);
        const evalOp = evaluateRecoveryOpportunity(lines, {
          status: convStatus,
          lastFrom,
        });
        if (!evalOp.include) continue;

        lostOpportunity = evalOp.lostOpportunity;
        outcome = evalOp.outcome;
        how = evalOp.how;
        hadProposal = evalOp.hadProposal;
        remarketingScore = evalOp.score;
      }

      const labels = conversationLabels(conv);
      const stage = pickKanbanStage(conv);
      const convStatus = convStatusOf(conv);
      const insights = buildRecoveryInsights({
        how,
        outcome,
        stage,
        labels,
        conv_status: convStatus,
        lost_opportunity: lostOpportunity,
        last_client_snippet: lastClientSnippet,
        had_proposal: hadProposal,
      });

      scored.push({
        score: filters.useHeuristic ? remarketingScore : 1,
        member: {
          conversation_id: displayId,
          contact_id: pickContactId(conv),
          contact_name: pickContactName(conv, displayId),
          conv_status: convStatus,
          inbox_id: pickInboxId(conv),
          stage,
          labels,
          lost_opportunity: lostOpportunity,
          outcome,
          how,
          had_proposal: hadProposal,
          last_client_snippet: lastClientSnippet,
          loss_summary: insights.loss_summary,
          approach_hint: insights.approach_hint,
        },
      });

      if (!filters.useHeuristic && scored.length >= filters.maxConversations) break;

      const membersFoundPreview = scored.length;
      await writeRecoveryScanProgress(campaignId, {
        phase: "analyzing",
        label: filters.useHeuristic
          ? "Analisando mensagens das conversas…"
          : "Aplicando filtros de CRM e limite…",
        startedAt,
        typicalMinutes,
        conversationsTarget: filters.maxConversations,
        conversationsListed: pool.length,
        conversationsAnalyzed: analyzed,
        conversationsAnalyzeTotal: analyzeTotal,
        membersFound: membersFoundPreview,
      });
    }

    scored.sort((a, b) => b.score - a.score);
    const members = scored.slice(0, filters.maxConversations).map((s) => s.member);

    if (!members.length) {
      throw new Error(
        exclude.size
          ? "Não há conversas novas com esses filtros. Tente ampliar o limite ou afrouxar filtros."
          : "Nenhuma conversa na cohort com esses filtros (confira inbox, CRM e heurística).",
      );
    }

    await writeRecoveryScanProgress(
      campaignId,
      {
        phase: "saving",
        label: "Salvando contatos na lista…",
        startedAt,
        typicalMinutes,
        conversationsTarget: filters.maxConversations,
        conversationsListed: pool.length,
        conversationsAnalyzed: analyzed,
        conversationsAnalyzeTotal: analyzeTotal,
        membersFound: members.length,
      },
      { force: true },
    );

    await applyCohortMembers({
      campaignId,
      grokbotId,
      mergePolicy,
      members,
    });

    await clearRecoveryScanProgress(campaignId);

    await db
      .update(recoveryCampaigns)
      .set({
        filtersJson: JSON.stringify(filters),
        updatedAt: nowIso(),
      })
      .where(eq(recoveryCampaigns.id, campaignId));

    console.log(
      `[recovery] cohort scan OK bot=${grokbotId.slice(0, 8)}… n=${members.length} ${recoveryFiltersLabel(filters)}`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await clearRecoveryScanProgress(campaignId);
    await db
      .update(recoveryCampaigns)
      .set({
        scanStatus: "error",
        scanError: msg,
        updatedAt: nowIso(),
      })
      .where(eq(recoveryCampaigns.id, campaignId));
    throw err;
  }
}