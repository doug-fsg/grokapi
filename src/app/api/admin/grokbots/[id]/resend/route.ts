import { NextResponse } from "next/server";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import {
  notifyCrmFollowupInstruction,
  notifyCrmRoutineReminderInstruction,
} from "@/lib/runtime/outbound-notify";

const KINDS = {
  crm_followup: notifyCrmFollowupInstruction,
  crm_routine_reminder: notifyCrmRoutineReminderInstruction,
} as const;

/** Reenvia instruções ao runtime Grok (webhook de respostas). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  const body = (await req.json().catch(() => ({}))) as { kind?: string };
  const kind = String(body.kind ?? "");
  const send = KINDS[kind as keyof typeof KINDS];
  if (!send) return fail("Tipo de reenvio desconhecido.");
  try {
    await send(id);
    return NextResponse.json({ ok: true, kind });
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Falha ao reenviar.");
  }
}
