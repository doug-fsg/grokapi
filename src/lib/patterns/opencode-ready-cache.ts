import { isOpenCodeCliReady } from "@/lib/patterns/opencode-cascade";

const TTL_MS = 60_000;
let cache: { at: number; ok: boolean } | null = null;

/** Evita spawn do CLI a cada poll do modal (custa ~1s no Windows). */
export async function cachedOpenCodeCliReady(force = false): Promise<boolean> {
  const now = Date.now();
  if (!force && cache && now - cache.at < TTL_MS) return cache.ok;
  const ok = await isOpenCodeCliReady();
  cache = { at: now, ok };
  return ok;
}