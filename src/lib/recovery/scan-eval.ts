import { loadRecentPublicMessages, messageLine } from "@/lib/patterns/corpus";
import { evaluateRecoveryOpportunity } from "@/lib/recovery/heuristic";
import { buildRecoveryInsights } from "@/lib/recovery/member-insights";
import type { RecoveryPreviewMember } from "@/lib/recovery/filters";
import type { RecoveryScanCandidate } from "@/lib/recovery/scan-checkpoint";

const RECOVERY_MSG_CAP = 45;
const RECOVERY_MSG_PAGES = 4;

type MessagesClient = {
  getMessages(displayId: string | number, query?: { before?: number }): Promise<unknown>;
};

export async function scoreRecoveryCandidate(opts: {
  client: MessagesClient;
  candidate: RecoveryScanCandidate;
  useHeuristic: boolean;
  crmConfigured: boolean;
}): Promise<
  | { kind: "skip"; reason: "no_text" | "heuristic" }
  | { kind: "ok"; score: number; member: RecoveryPreviewMember }
> {
  const c = opts.candidate;
  let lostOpportunity = true;
  let outcome = "indefinido";
  let how = opts.crmConfigured ? "crm" : "—";
  let hadProposal = false;
  let lastClientSnippet: string | null = null;
  let remarketingScore = 1;

  if (opts.useHeuristic) {
    const msgs = await loadRecentPublicMessages(
      opts.client,
      c.conversation_id,
      RECOVERY_MSG_CAP,
      RECOVERY_MSG_PAGES,
    );
    const lines = msgs.map((m) => messageLine(m)).filter((l): l is string => Boolean(l));
    if (!lines.length) return { kind: "skip", reason: "no_text" };

    const clientLines = lines.filter((l) => l.startsWith("cliente:"));
    const lastClient = clientLines[clientLines.length - 1];
    if (lastClient) {
      lastClientSnippet = lastClient.replace(/^cliente:\s*/i, "").trim().slice(0, 160) || null;
    }
    const lastMsg = msgs[msgs.length - 1];
    const lastLine = lastMsg ? messageLine(lastMsg) : null;
    const lastFrom = lastLine?.startsWith("cliente:") ? "cliente" : lastLine ? "agente" : null;
    const evalOp = evaluateRecoveryOpportunity(lines, {
      status: c.conv_status,
      lastFrom,
    });
    if (!evalOp.include) return { kind: "skip", reason: "heuristic" };

    lostOpportunity = evalOp.lostOpportunity;
    outcome = evalOp.outcome;
    how = evalOp.how;
    hadProposal = evalOp.hadProposal;
    remarketingScore = evalOp.score;
  }

  const insights = buildRecoveryInsights({
    how,
    outcome,
    stage: c.stage,
    labels: c.labels,
    conv_status: c.conv_status,
    lost_opportunity: lostOpportunity,
    last_client_snippet: lastClientSnippet,
    had_proposal: hadProposal,
  });

  return {
    kind: "ok",
    score: opts.useHeuristic ? remarketingScore : 1,
    member: {
      conversation_id: c.conversation_id,
      contact_id: c.contact_id,
      contact_name: c.contact_name,
      conv_status: c.conv_status,
      inbox_id: c.inbox_id,
      stage: c.stage,
      labels: c.labels,
      lost_opportunity: lostOpportunity,
      outcome,
      how,
      had_proposal: hadProposal,
      last_client_snippet: lastClientSnippet,
      loss_summary: insights.loss_summary,
      approach_hint: insights.approach_hint,
    },
  };
}
