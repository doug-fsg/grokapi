/** Intervalo mínimo entre gravações sugeridas ao Grok (evita tool a cada mensagem). */
export function crmUpdateMinIntervalMs() {
  const raw = Number(process.env.CRM_UPDATE_MIN_INTERVAL_MINUTES ?? "30");
  const minutes = Number.isFinite(raw) && raw > 0 ? raw : 30;
  return minutes * 60 * 1000;
}

export type CrmStaleRow = {
  lastMessageAt: string | null;
  crmUpdatedAt: string | null;
  lastMessageFrom: string | null;
  summaryNotes: string | null;
};

export function crmLeadStale(row: CrmStaleRow): boolean {
  if (row.lastMessageFrom !== "client" || !row.lastMessageAt) return false;
  if (!row.crmUpdatedAt) return true;
  return row.crmUpdatedAt < row.lastMessageAt;
}

/** Quando true, o runtime pode chamar update_lead / log_lead_action neste turno. */
export function crmSyncRecommended(row: CrmStaleRow): boolean {
  if (!crmLeadStale(row)) return false;
  if (!row.summaryNotes?.trim()) return true;
  if (row.crmUpdatedAt) {
    const since = Date.now() - new Date(row.crmUpdatedAt).getTime();
    if (since >= 0 && since < crmUpdateMinIntervalMs()) return false;
  }
  return true;
}