import { and, eq, gte } from "drizzle-orm";
import { recoverStuckRunningJobs } from "@/lib/jobs/recover-stuck";
import { getDb } from "@/lib/db";
import {
  dashboardDailyStats,
  domainEvents,
  grokbots,
  jobs,
  paymentEvents,
} from "@/lib/db/schema";
import { handleManytalksWebhook, recordBotError } from "@/lib/runtime/manytalks-handler";
import { handleAsaasWebhook } from "@/lib/runtime/asaas-handler";
import { jsonParse, nowIso } from "@/lib/utils";
import { reconcileAsaas, reconcileMercadoPago } from "@/lib/payments/reconcile";
import { processCheckoutPaidActions } from "@/lib/payments/paid-actions";
import { claimPendingJobs, completeJob, failJob } from "./queue";

export async function processJob(job: {
  id: string;
  type: string;
  payloadJson: string;
}) {
  const payload = jsonParse<Record<string, unknown>>(job.payloadJson, {});
  try {
    if (job.type === "process_manytalks_webhook") {
      await handleManytalksWebhook(payload);
    } else if (job.type === "process_asaas_webhook") {
      await handleAsaasWebhook(String(payload.grokbotId), payload.body as Record<string, unknown>);
    } else if (job.type === "process_mercado_pago_payment") {
      await reconcileMercadoPago({
        paymentId: String(payload.paymentId ?? ""), grokbotId: String(payload.grokbotId ?? ""),
        sellerId: String(payload.sellerId ?? ""),
      });
    } else if (job.type === "process_asaas_checkout") {
      await reconcileAsaas({
        grokbotId: String(payload.grokbotId ?? ""), checkoutId: String(payload.checkoutId ?? ""),
        reference: String(payload.reference ?? ""), status: String(payload.status ?? ""),
      });
    } else if (job.type === "process_checkout_paid_actions") {
      await processCheckoutPaidActions(String(payload.checkoutId ?? ""));
    } else if (job.type === "aggregate_dashboard_daily") {
      const grokbotId = String(payload.grokbotId ?? "");
      if (grokbotId === "*") {
        const bots = await getDb().select({ id: grokbots.id }).from(grokbots);
        for (const bot of bots) await aggregateDashboard(bot.id);
      } else if (grokbotId) {
        await aggregateDashboard(grokbotId);
      }
    } else if (job.type === "build_recovery_cohort") {
      const grokbotId = String(payload.grokbotId ?? "");
      const campaignId = String(payload.campaignId ?? "");
      if (!grokbotId || !campaignId) throw new Error("build_recovery_cohort exige grokbotId e campaignId");
      const { normalizeRecoveryFilters } = await import("@/lib/recovery/filters");
      const { runRecoveryCohortScan } = await import("@/lib/recovery/scan");
      const filters = normalizeRecoveryFilters(payload.filters);
      const mergePolicy =
        payload.mergePolicy === "replace" ? ("replace" as const) : ("merge" as const);
      const scanMode = payload.scanMode === "append" ? "append" : "fresh";
      let excludeConversationIds: string[] = [];
      if (Array.isArray(payload.excludeConversationIds)) {
        excludeConversationIds = payload.excludeConversationIds.map((x) => String(x));
      } else if (scanMode === "append") {
        const { listActiveMemberConversationIds } = await import("@/lib/recovery/campaign-store");
        excludeConversationIds = await listActiveMemberConversationIds(campaignId);
      }
      await runRecoveryCohortScan(grokbotId, campaignId, filters, mergePolicy, {
        excludeConversationIds:
          scanMode === "append" || excludeConversationIds.length
            ? excludeConversationIds
            : undefined,
        jobId: job.id,
        scanMode,
      });
    } else if (job.type === "run_recovery_outreach") {
      const grokbotId = String(payload.grokbotId ?? "");
      const campaignId = String(payload.campaignId ?? "");
      if (!grokbotId || !campaignId) throw new Error("run_recovery_outreach exige grokbotId e campaignId");
      const { runRecoveryOutreach } = await import("@/lib/recovery/outreach");
      await runRecoveryOutreach(campaignId, grokbotId);
    } else if (job.type === "flush_relay_coalesce") {
      const grokbotId = String(payload.grokbotId ?? "");
      const conversationId = String(payload.conversationId ?? "");
      if (!grokbotId || !conversationId) {
        throw new Error("flush_relay_coalesce exige grokbotId e conversationId");
      }
      const { flushRelayCoalesce } = await import("@/lib/runtime/relay-coalesce");
      await flushRelayCoalesce(grokbotId, conversationId);
    } else if (job.type === "scan_reply_overdue") {
      const { runReplyOverdueScan } = await import("@/lib/runtime/pending-relay-turn");
      await runReplyOverdueScan();
    } else if (job.type === "scan_win_patterns") {
      const grokbotId = String(payload.grokbotId ?? "");
      const scanId = String(payload.scanId ?? "");
      if (!grokbotId || !scanId) throw new Error("scan_win_patterns exige grokbotId e scanId");
      const { isCancelError, isScanCancelled } = await import("@/lib/patterns/cancel");
      if (await isScanCancelled(scanId)) {
        await getDb()
          .update(jobs)
          .set({ status: "cancelled", lastError: "Cancelado pelo operador" })
          .where(eq(jobs.id, job.id));
        return;
      }
      const { runPatternScan, markPatternScanFailed } = await import("@/lib/patterns/scan");
      try {
        console.log(
          `[pattern-scan] job start scanId=${scanId.slice(0, 8)}… grokbot=${grokbotId.slice(0, 8)}…`,
        );
        await runPatternScan(grokbotId, scanId, payload.filters);
        console.log(`[pattern-scan] job OK scanId=${scanId.slice(0, 8)}…`);
      } catch (scanErr) {
        if (isCancelError(scanErr) || (await isScanCancelled(scanId))) {
          console.log(`[pattern-scan] job cancelado scanId=${scanId.slice(0, 8)}…`);
          await getDb()
            .update(jobs)
            .set({ status: "cancelled", lastError: "Cancelado pelo operador" })
            .where(eq(jobs.id, job.id));
          return;
        }
        const msg = scanErr instanceof Error ? scanErr.message : String(scanErr);
        console.error(`[pattern-scan] job FAIL scanId=${scanId.slice(0, 8)}…`, msg);
        await markPatternScanFailed(scanId, msg);
        const noRetry =
          /sem mensagens públicas|Nenhuma conversa encontrada|OpenCode|Token ManyTalks/i.test(msg);
        const { writeActionLog } = await import("@/lib/logs/write");
        await writeActionLog({
          grokbotId,
          kind: "playbook_scan_error",
          payload: { scanId, error: msg, filters: payload.filters ?? null },
        });
        await failJob(job.id, msg, !noRetry);
        return;
      }
    } else {
      throw new Error(`job_type desconhecido: ${job.type}`);
    }
    await completeJob(job.id);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      payload.grokbotId &&
      job.type !== "scan_reply_overdue" &&
      job.type !== "flush_relay_coalesce" &&
      job.type !== "scan_win_patterns" &&
      job.type !== "build_recovery_cohort" &&
      job.type !== "run_recovery_outreach"
    ) {
      await recordBotError(String(payload.grokbotId), msg, { source: `job:${job.type}` });
    }
    await failJob(job.id, msg);
  }
}

export async function drainJobs(limit = 8) {
  const { flushDueRelayCoalesceBuffers } = await import("@/lib/runtime/relay-coalesce");
  await flushDueRelayCoalesceBuffers();
  const { recoverStuckScanJobs } = await import("@/lib/patterns/cancel");
  await recoverStuckScanJobs();
  await recoverStuckRunningJobs();
  const claimed = await claimPendingJobs(limit);
  // Scans longos um a um: evita marcar vários como running e travar a fila.
  const longJobs = new Set(["scan_win_patterns", "build_recovery_cohort", "run_recovery_outreach"]);
  const scans = claimed.filter((j) => longJobs.has(j.type));
  const others = claimed.filter((j) => !longJobs.has(j.type));
  for (const job of others) {
    await processJob(job);
  }
  if (scans[0]) {
    await processJob(scans[0]);
    for (const extra of scans.slice(1)) {
      await getDb().update(jobs).set({ status: "pending" }).where(eq(jobs.id, extra.id));
    }
  }
  return claimed.length;
}

async function aggregateDashboard(grokbotId: string) {
  const db = getDb();
  const day = new Date().toISOString().slice(0, 10);
  const start = `${day}T00:00:00.000Z`;
  const events = await db
    .select()
    .from(domainEvents)
    .where(and(eq(domainEvents.grokbotId, grokbotId), gte(domainEvents.createdAt, start)));
  const payments = await db
    .select()
    .from(paymentEvents)
    .where(eq(paymentEvents.grokbotId, grokbotId));
  const paid = payments.filter((p) =>
    String(p.status ?? "").toUpperCase().match(/RECEIVED|CONFIRMED|PAID/),
  );
  const stats = {
    events: events.length,
    payments: payments.length,
    paid: paid.length,
    paidAmount: paid.reduce((s, p) => s + Number(p.amount ?? 0), 0),
  };
  const [existing] = await db
    .select()
    .from(dashboardDailyStats)
    .where(
      and(eq(dashboardDailyStats.grokbotId, grokbotId), eq(dashboardDailyStats.day, day)),
    )
    .limit(1);
  if (existing) {
    await db
      .update(dashboardDailyStats)
      .set({ statsJson: JSON.stringify(stats) })
      .where(eq(dashboardDailyStats.id, existing.id));
    return;
  }
  await db.insert(dashboardDailyStats).values({
    id: crypto.randomUUID(),
    grokbotId,
    day,
    statsJson: JSON.stringify(stats),
  });
  void nowIso;
}
