import { NextResponse } from "next/server";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import { saveSecrets } from "@/lib/admin/grokbot-service";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  const body = (await req.json()) as {
    manytalksToken?: string;
    asaasApiKey?: string;
  };
  try {
    await saveSecrets(id, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Falha ao cifrar.", 500);
  }
}
