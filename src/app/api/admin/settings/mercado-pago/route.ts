import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, superAdminGuard } from "@/lib/admin/http";
import { connectMarketplace } from "@/lib/payments/marketplace";

const schema = z.object({
  clientId: z.string().trim().regex(/^\d{1,30}$/),
  clientSecret: z.string().trim().min(8).max(512),
  webhookSecret: z.string().trim().min(16).max(512).optional(),
});

export async function PUT(req: Request) {
  const { error } = await superAdminGuard();
  if (error) return error;
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return fail("Confira o Client ID, o Client Secret e a assinatura secreta.");
  try {
    return NextResponse.json(await connectMarketplace(input.data));
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Falha ao vincular a aplicação.");
  }
}
