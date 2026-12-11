import { NextResponse } from "next/server";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import { rotateRuntimeToken } from "@/lib/admin/grokbot-service";
import { appUrl } from "@/lib/utils";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  try {
    const token = await rotateRuntimeToken(id);
    return NextResponse.json({
      runtime_token: token,
      manifest_url: `${appUrl()}/api/library/v1/manifest`,
    });
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Falha.", 500);
  }
}
