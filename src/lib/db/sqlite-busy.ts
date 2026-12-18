/** Erros de contenção SQLite — retentar com backoff e reconectar se necessário. */
export function isSqliteBusyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /SQLITE_BUSY/i.test(msg);
}

export async function withSqliteRetry<T>(
  fn: () => Promise<T>,
  opts?: { retries?: number; onBusy?: () => void },
): Promise<T> {
  const retries = opts?.retries ?? 6;
  let last: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      if (!isSqliteBusyError(err) || attempt >= retries - 1) throw err;
      opts?.onBusy?.();
      const delay = Math.min(800, 40 * 2 ** attempt);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw last;
}