import { NextResponse } from "next/server";
import { adminGuard, fail } from "@/lib/admin/http";
import { issueInvitation } from "@/lib/payments/invitations";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { error } = await adminGuard();
  if (error) return error;
  try {
    return NextResponse.json(await issueInvitation((await ctx.params).id), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Falha ao gerar o convite.");
  }
}
