import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbots } from "@/lib/db/schema";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import {
  addRelayAllowlistEntry,
  listRelayAllowlist,
  removeRelayAllowlistEntry,
} from "@/lib/recovery/relay-allowlist";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  const [bot] = await getDb().select().from(grokbots).where(eq(grokbots.id, id)).limit(1);
  if (!bot) return fail("Não encontrado.", 404);
  const entries = await listRelayAllowlist(id);
  return NextResponse.json({ entries });
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  const [bot] = await getDb().select().from(grokbots).where(eq(grokbots.id, id)).limit(1);
  if (!bot) return fail("Não encontrado.", 404);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const conversationId = String(body.conversation_id ?? body.conversationId ?? "").trim();
  if (!conversationId) return fail("conversation_id (display_id) é obrigatório.", 400);

  const contactRaw = body.contact_id ?? body.contactId;
  const contactId =
    contactRaw === null || contactRaw === undefined || contactRaw === ""
      ? null
      : Number(contactRaw);

  try {
    const entryId = await addRelayAllowlistEntry(id, {
      conversationId,
      contactId: Number.isFinite(contactId) ? contactId : null,
      label: body.label != null ? String(body.label) : null,
      note: body.note != null ? String(body.note) : null,
    });
    const entries = await listRelayAllowlist(id);
    return NextResponse.json({ ok: true, id: entryId, entries });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Falha", 400);
  }
}

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;
  const url = new URL(req.url);
  const entryId = url.searchParams.get("entryId");
  if (!entryId) return fail("entryId obrigatório.", 400);
  await removeRelayAllowlistEntry(id, entryId);
  const entries = await listRelayAllowlist(id);
  return NextResponse.json({ ok: true, entries });
}