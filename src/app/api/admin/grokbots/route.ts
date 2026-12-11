import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { grokbots } from "@/lib/db/schema";
import { adminGuard, fail } from "@/lib/admin/http";
import { filterGrokbotsForSession } from "@/lib/admin/operator-access";
import { createGrokbot } from "@/lib/admin/grokbot-service";
import { getLatestPlaybookStatusByBot } from "@/lib/patterns/scan";
import { getRecoveryStatusByBot } from "@/lib/recovery/status";

export async function GET() {
  const { session, error } = await adminGuard();
  if (error) return error;
  const all = await getDb().select().from(grokbots).orderBy(desc(grokbots.updatedAt));
  const rows = filterGrokbotsForSession(all, session.role);
  const ids = rows.map((r) => r.id);
  const playbookByBot = await getLatestPlaybookStatusByBot(ids);
  const recoveryByBot = await getRecoveryStatusByBot(ids);
  return NextResponse.json({
    role: session.role,
    grokbots: rows.map((r) => ({
      ...r,
      playbook: playbookByBot[r.id] ?? null,
      recovery: recoveryByBot[r.id] ?? null,
      ...(session.role === "super_admin"
        ? { hiddenFromOperators: r.hiddenFromOperators }
        : {}),
    })),
  });
}

const createSchema = z.object({
  name: z.string().min(2),
  manytalksAccountId: z.coerce.number().int().positive(),
});

export async function POST(req: Request) {
  const { error } = await adminGuard();
  if (error) return error;
  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) return fail("Nome e account_id são obrigatórios.");
  try {
    const created = await createGrokbot(parsed.data);
    return NextResponse.json(created);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Falha ao criar.", 500);
  }
}
