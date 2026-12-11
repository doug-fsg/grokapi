import { NextResponse } from "next/server";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import { registerManytalksWebhook } from "@/lib/admin/register-manytalks-webhook";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  try {
    const result = await registerManytalksWebhook(id);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao registrar webhook.";
    const status = message.includes("não encontrado")
      ? 404
      : message.includes("ausente")
        ? 400
        : 502;
    return fail(message, status);
  }
}
