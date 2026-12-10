import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { domainEvents } from "@/lib/db/schema";
import {
  clampMonthKey,
  currentMonthKey,
  monthLabel,
  parseMonthKey,
  shiftMonth,
  type MonthKey,
} from "@/lib/dashboard/analytics/period";

export type DashboardMonthNav = {
  monthKey: MonthKey;
  label: string;
  prevKey: MonthKey | null;
  nextKey: MonthKey | null;
};

export async function resolveDashboardMonth(
  grokbotId: string,
  requested?: string | null,
): Promise<DashboardMonthNav> {
  const maxKey = currentMonthKey();
  const minKey = await earliestMonthKey(grokbotId, maxKey);
  const parsed = parseMonthKey(requested ?? undefined);
  const monthKey = clampMonthKey(parsed ?? maxKey, minKey, maxKey);
  return {
    monthKey,
    label: monthLabel(monthKey),
    prevKey: monthKey > minKey ? shiftMonth(monthKey, -1) : null,
    nextKey: monthKey < maxKey ? shiftMonth(monthKey, 1) : null,
  };
}

async function earliestMonthKey(grokbotId: string, fallback: MonthKey): Promise<MonthKey> {
  const db = getDb();
  const [row] = await db
    .select({ createdAt: domainEvents.createdAt })
    .from(domainEvents)
    .where(eq(domainEvents.grokbotId, grokbotId))
    .orderBy(asc(domainEvents.createdAt))
    .limit(1);
  if (!row?.createdAt) return fallback;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  })
    .formatToParts(new Date(row.createdAt))
    .reduce<Record<string, string>>((acc, p) => {
      if (p.type !== "literal") acc[p.type] = p.value;
      return acc;
    }, {});
  if (!parts.year || !parts.month) return fallback;
  return `${parts.year}-${parts.month}` as MonthKey;
}