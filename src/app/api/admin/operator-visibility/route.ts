import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { grokbots } from "@/lib/db/schema";
import { adminGuard, fail, superAdminGuard } from "@/lib/admin/http";
import { filterGrokbotsForSession } from "@/lib/admin/operator-access";
import { nowIso } from "@/lib/utils";

export async function GET() {
  const { session, error } = await superAdminGuard();
  if (error) return error;
  const rows = await getDb().select().from(grokbots).orderBy(asc(grokbots.name));
  return NextResponse.json({
    grokbots: rows.map((r) => ({
      id: r.id,
      name: r.name,
      manytalksAccountId: r.manytalksAccountId,
      hiddenFromOperators: r.hiddenFromOperators,
    })),
    role: session.role,
  });
}

const putSchema = z.object({
  hiddenGrokbotIds: z.array(z.string().uuid()),
});

export async function PUT(req: Request) {
  const { error } = await superAdminGuard();
  if (error) return error;
  const parsed = putSchema.safeParse(await req.json());
  if (!parsed.success) return fail("Lista hiddenGrokbotIds inválida.");
  const hidden = new Set(parsed.data.hiddenGrokbotIds);
  const db = getDb();
  const rows = await db.select({ id: grokbots.id }).from(grokbots);
  const ts = nowIso();
  for (const row of rows) {
    await db
      .update(grokbots)
      .set({ hiddenFromOperators: hidden.has(row.id), updatedAt: ts })
      .where(eq(grokbots.id, row.id));
  }
  return NextResponse.json({ ok: true });
}

/** Operadores podem listar só bots visíveis (para filtros em logs). */
export async function POST() {
  const { session, error } = await adminGuard();
  if (error) return error;
  const rows = await getDb().select().from(grokbots).orderBy(asc(grokbots.name));
  return NextResponse.json({
    grokbots: filterGrokbotsForSession(rows, session.role).map((r) => ({
      id: r.id,
      name: r.name,
      manytalksAccountId: r.manytalksAccountId,
    })),
  });
}