import { unwrapList } from "@/lib/manytalks/client";

export type RecoveryInboxKind = "whatsapp" | "api";

export type RecoveryInboxOption = {
  id: number;
  name: string;
  kind: RecoveryInboxKind;
  configured: boolean;
};

export function recoveryInboxKind(row: Record<string, unknown>): RecoveryInboxKind | null {
  const channelType = String(row.channel_type ?? row.channel ?? "").toLowerCase();
  if (/whatsapp|wa_cloud|channel::whatsapp/.test(channelType)) return "whatsapp";
  if (/channel::api|\bapi\b/.test(channelType)) return "api";

  const blob = [row.medium, row.name]
    .map((x) => String(x ?? "").toLowerCase())
    .join(" ");
  if (/whatsapp|wa_cloud/.test(blob)) return "whatsapp";
  if (/\bapi\b/.test(blob)) return "api";
  return null;
}

export function parseRecoveryInboxOptions(
  raw: unknown,
  configuredIds: Set<number>,
): RecoveryInboxOption[] {
  const rows = unwrapList<Record<string, unknown>>(
    raw as Record<string, unknown>[] | { payload?: Record<string, unknown>[] },
  );
  const out: RecoveryInboxOption[] = [];
  const seen = new Set<number>();
  for (const row of rows) {
    const id = Number(row.id);
    if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;
    const kind = recoveryInboxKind(row) ?? (configuredIds.has(id) ? "whatsapp" : null);
    if (!kind) continue;
    seen.add(id);
    out.push({
      id,
      name: String(row.name ?? id),
      kind,
      configured: configuredIds.has(id),
    });
  }
  out.sort((a, b) => {
    if (a.configured !== b.configured) return a.configured ? -1 : 1;
    return a.name.localeCompare(b.name, "pt-BR");
  });
  return out;
}

export function fallbackBotInboxOptions(
  botInboxes: { inboxId: number; inboxName: string | null }[],
): RecoveryInboxOption[] {
  return botInboxes
    .filter((i) => Number.isFinite(i.inboxId) && i.inboxId > 0)
    .map((i) => ({
      id: i.inboxId,
      name: i.inboxName?.trim() || String(i.inboxId),
      kind: "whatsapp" as const,
      configured: true,
    }));
}
