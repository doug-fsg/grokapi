import { NextResponse } from "next/server";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import { notifyManifestPublished } from "@/lib/runtime/outbound-notify";
import { publishManifest } from "@/lib/manifest/publish";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  try {
    const manifest = await publishManifest(id);
    const notify = await notifyManifestPublished(id);
    return NextResponse.json({
      manifest_version: manifest.manifest_version,
      etag: manifest.etag,
      outbound_notify: notify,
    });
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Falha ao publicar.", 500);
  }
}
