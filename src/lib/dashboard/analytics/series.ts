/** Segunda-feira UTC da semana de um instante ISO. */
export function weekStartUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCHours(0, 0, 0, 0);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function lastNWeekStarts(weeks: number, now = new Date()): string[] {
  const cursor = new Date(now);
  cursor.setUTCHours(0, 0, 0, 0);
  const day = cursor.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  cursor.setUTCDate(cursor.getUTCDate() + diff);
  const out: string[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const w = new Date(cursor);
    w.setUTCDate(cursor.getUTCDate() - i * 7);
    out.push(w.toISOString().slice(0, 10));
  }
  return out;
}

export type WeeklyPoint = {
  weekStart: string;
  attended: number;
  paid: number;
  revenue: number;
};

export function buildWeeklySeries(input: {
  weekStarts: string[];
  firstHandledAt: Map<string, string>;
  firstPaidAt: Map<string, string>;
  paidEventsInWeek: Map<string, number>;
}): WeeklyPoint[] {
  const { weekStarts, firstHandledAt, firstPaidAt, paidEventsInWeek } = input;
  const attendedByWeek = new Map<string, number>();
  const paidConvByWeek = new Map<string, number>();

  for (const [, iso] of firstHandledAt) {
    const w = weekStartUtc(iso);
    if (!w) continue;
    attendedByWeek.set(w, (attendedByWeek.get(w) ?? 0) + 1);
  }
  for (const [, iso] of firstPaidAt) {
    const w = weekStartUtc(iso);
    if (!w) continue;
    paidConvByWeek.set(w, (paidConvByWeek.get(w) ?? 0) + 1);
  }

  return weekStarts.map((weekStart) => ({
    weekStart,
    attended: attendedByWeek.get(weekStart) ?? 0,
    paid: paidConvByWeek.get(weekStart) ?? 0,
    revenue: paidEventsInWeek.get(weekStart) ?? 0,
  }));
}

/** Receita por semana: data do evento pago (deduplicado), não “primeira pago na conversa”. */
export type DailyPoint = {
  day: string;
  attended: number;
  paid: number;
  revenue: number;
};

/** Contagem por dia civil (YYYY-MM-DD), primeiro evento na conversa. */
export function buildDailySeries(input: {
  days: string[];
  firstHandledAt: Map<string, string>;
  firstPaidAt: Map<string, string>;
  paidRevenueByDay: Map<string, number>;
  dayOf: (iso: string) => string;
}): DailyPoint[] {
  const attendedByDay = new Map<string, number>();
  const paidByDay = new Map<string, number>();

  for (const [, iso] of input.firstHandledAt) {
    const day = input.dayOf(iso);
    if (!day) continue;
    attendedByDay.set(day, (attendedByDay.get(day) ?? 0) + 1);
  }
  for (const [, iso] of input.firstPaidAt) {
    const day = input.dayOf(iso);
    if (!day) continue;
    paidByDay.set(day, (paidByDay.get(day) ?? 0) + 1);
  }

  return input.days.map((day) => ({
    day,
    attended: attendedByDay.get(day) ?? 0,
    paid: paidByDay.get(day) ?? 0,
    revenue: input.paidRevenueByDay.get(day) ?? 0,
  }));
}

export function revenueByDayFromPaidRows(
  rows: { createdAt: string; amount: string | null; status: string | null }[],
  isPaid: (s: string | null) => boolean,
  dayOf: (iso: string) => string,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of rows) {
    if (!isPaid(row.status)) continue;
    const day = dayOf(row.createdAt);
    if (!day) continue;
    const n = Number(row.amount ?? 0);
    if (!Number.isFinite(n) || n <= 0) continue;
    out.set(day, (out.get(day) ?? 0) + n);
  }
  return out;
}

export function revenueByWeekFromPaidRows(
  rows: { createdAt: string; amount: string | null; status: string | null }[],
  isPaid: (s: string | null) => boolean,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of rows) {
    if (!isPaid(row.status)) continue;
    const w = weekStartUtc(row.createdAt);
    if (!w) continue;
    const n = Number(row.amount ?? 0);
    if (!Number.isFinite(n) || n <= 0) continue;
    out.set(w, (out.get(w) ?? 0) + n);
  }
  return out;
}