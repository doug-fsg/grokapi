import { NextResponse } from "next/server";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import { compileManifest } from "@/lib/manifest/compile";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  const manifest = await compileManifest(id, { includeSecrets: false });
  if (!manifest) return fail("Config incompleta.", 404);
  return NextResponse.json(manifest);
}
