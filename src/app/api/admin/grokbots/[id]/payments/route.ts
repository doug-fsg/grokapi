import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import { getDb } from "@/lib/db";
import { grokbots } from "@/lib/db/schema";
import { catalogSchema } from "@/lib/payments/catalog";
import { paymentSettingsView, savePaymentSettings } from "@/lib/payments/settings";

type Context = { params: Promise<{ id: string }> };
const noStore = { headers: { "Cache-Control": "no-store" } };
const schema = z.object({
  draft: catalogSchema,
  asaasApiKey: z.string().trim().min(8).max(512).optional(),
  asaasWebhookSecret: z.string().trim().min(32).max(128).optional(),
});

async function findBot(id: string) {
  return getDb().select({ id: grokbots.id }).from(grokbots).where(eq(grokbots.id, id)).get();
}

export async function GET(_req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  if (!await findBot(id)) return fail("Agente não encontrado.", 404);
  return NextResponse.json(await paymentSettingsView(id), noStore);
}

export async function PUT(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  if (!await findBot(id)) return fail("Agente não encontrado.", 404);
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    const issue = body.error.issues.find((entry) => entry.code === "custom");
    return fail(issue?.message ?? "Confira os produtos, valores, splits e credenciais.");
  }
  try {
    await savePaymentSettings(id, body.data.draft, body.data);
    return NextResponse.json(await paymentSettingsView(id), noStore);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Falha ao salvar pagamentos.");
  }
}
