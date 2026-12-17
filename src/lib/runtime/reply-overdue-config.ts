/** Intervalos fixos da v1: 3 min, depois +10, depois +20. Máximo 3 avisos. */
export const REPLY_OVERDUE_FIRST_MS = 3 * 60_000;
export const REPLY_OVERDUE_SECOND_GAP_MS = 10 * 60_000;
export const REPLY_OVERDUE_THIRD_GAP_MS = 20 * 60_000;
export const REPLY_OVERDUE_MAX = 3;
export const REPLY_OVERDUE_BATCH = 50;

export const REPLY_OVERDUE_INSTRUCTION =
  "Cliente sem resposta ainda. Não é mensagem nova do cliente. Se já enviou send_reply ou send_media para este manytalks.message_id, ignore. Não envie mensagem ao cliente só por causa deste aviso. Se um agente já respondeu no ManyTalks, ignore.";

export type NudgeSchedule = {
  status: "pending" | "exhausted";
  nextNudgeAt: string | null;
};

/** `nudgeCount` é o valor já incrementado (1, 2 ou 3). */
export function scheduleAfterNudge(nudgeCount: number, fromMs: number): NudgeSchedule {
  if (nudgeCount >= REPLY_OVERDUE_MAX) {
    return { status: "exhausted", nextNudgeAt: null };
  }
  const gap = nudgeCount === 1 ? REPLY_OVERDUE_SECOND_GAP_MS : REPLY_OVERDUE_THIRD_GAP_MS;
  return { status: "pending", nextNudgeAt: new Date(fromMs + gap).toISOString() };
}

export function canClaimNudge(status: string): boolean {
  return status === "pending";
}

export function firstNudgeAt(forwardedAtMs: number): string {
  return new Date(forwardedAtMs + REPLY_OVERDUE_FIRST_MS).toISOString();
}
