const TZ = "America/Sao_Paulo";

export type MonthKey = `${number}-${string}`;

export function currentMonthKey(now = new Date()): MonthKey {
  const parts = monthParts(now);
  return `${parts.year}-${parts.month}` as MonthKey;
}

export function parseMonthKey(raw: string | undefined | null): MonthKey | null {
  if (!raw) return null;
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(raw.trim());
  if (!m) return null;
  return `${m[1]}-${m[2]}` as MonthKey;
}

function monthParts(d: Date) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
  });
  const map = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  return { year: map.year ?? "1970", month: map.month ?? "01" };
}

export function monthLabel(key: MonthKey): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  const label = d.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: TZ });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function dayKeyBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-CA", { timeZone: TZ });
}

export function isoInMonth(iso: string, monthKey: MonthKey): boolean {
  const day = dayKeyBr(iso);
  return day.startsWith(`${monthKey}-`);
}

export function daysInMonth(monthKey: MonthKey): string[] {
  const [y, m] = monthKey.split("-").map(Number);
  const len = new Date(y, m, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= len; d++) {
    out.push(`${monthKey}-${String(d).padStart(2, "0")}`);
  }
  return out;
}

export function shiftMonth(monthKey: MonthKey, delta: number): MonthKey {
  const [y, m] = monthKey.split("-").map(Number);
  let year = y;
  let month = m + delta;
  while (month > 12) {
    month -= 12;
    year += 1;
  }
  while (month < 1) {
    month += 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, "0")}` as MonthKey;
}

export function monthRangeKeys(from: MonthKey, to: MonthKey): MonthKey[] {
  const out: MonthKey[] = [];
  let cursor: MonthKey = from;
  for (let guard = 0; guard < 240; guard++) {
    out.push(cursor);
    if (cursor === to) break;
    cursor = shiftMonth(cursor, 1);
  }
  return out;
}

export function clampMonthKey(key: MonthKey, min: MonthKey, max: MonthKey): MonthKey {
  if (key < min) return min;
  if (key > max) return max;
  return key;
}