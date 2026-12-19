function envInt(name: string, fallback: number, min: number, max: number): number {
  const n = Number(process.env[name]);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

/** Teto de conversas listadas numa busca. Padrão 2000 (produção). Máx. absoluto 20 mil. */
export function recoveryListMax(): number {
  return envInt("RECOVERY_LIST_MAX", 2000, 200, 20_000);
}

/** Conversas analisadas por lote antes de devolver o worker (webhooks/atendimento). */
export function recoveryBatchSize(): number {
  return envInt("RECOVERY_BATCH_SIZE", 40, 10, 120);
}

/** Páginas ManyTalks para a listagem de públicos. Playbook continua com o teto antigo. */
export function recoveryListMaxPages(listCap: number): number {
  const computed = Math.max(8, Math.ceil(listCap / 8));
  const fromEnv = Number(process.env.RECOVERY_LIST_MAX_PAGES);
  const cap =
    Number.isFinite(fromEnv) && fromEnv > 0 ? Math.floor(fromEnv) : computed;
  return Math.min(800, Math.max(8, cap));
}

export function recoveryScanStuckMs(): number {
  return envInt("RECOVERY_SCAN_STUCK_MS", 15 * 60_000, 8 * 60_000, 60 * 60_000);
}

export function recoveryListCap(opts: {
  useHeuristic: boolean;
  maxConversations: number;
  excludeCount: number;
}): number {
  const raw = opts.useHeuristic
    ? Math.max(opts.maxConversations * 20, 400) + opts.excludeCount + 50
    : Math.max(opts.maxConversations * 6, opts.maxConversations + opts.excludeCount) + 50;
  return Math.min(raw, recoveryListMax());
}
