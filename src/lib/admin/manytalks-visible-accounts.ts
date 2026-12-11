import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbots } from "@/lib/db/schema";
import { filterGrokbotsForSession, isSuperAdmin, type AdminSession } from "@/lib/admin/operator-access";

export async function visibleManytalksAccountIds(session: AdminSession): Promise<Set<number> | null> {
  if (isSuperAdmin(session.role)) return null;
  const db = getDb();
  const rows = filterGrokbotsForSession(await db.select().from(grokbots), session.role);
  return new Set(rows.map((r) => r.manytalksAccountId));
}

export function filterManytalksAccounts<T extends { id: number }>(
  accounts: T[],
  allowed: Set<number> | null,
) {
  if (!allowed) return accounts;
  return accounts.filter((a) => allowed.has(a.id));
}