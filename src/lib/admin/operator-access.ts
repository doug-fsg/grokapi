import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { grokbots, type OperatorRole, operators } from "@/lib/db/schema";

export type AdminSession = {
  operatorId: string;
  email: string;
  role: OperatorRole;
};

export function isSuperAdmin(role: OperatorRole) {
  return role === "super_admin";
}

export function grokbotVisibleToOperator(
  hiddenFromOperators: boolean,
  role: OperatorRole,
) {
  if (isSuperAdmin(role)) return true;
  return !hiddenFromOperators;
}

export function filterGrokbotsForSession<T extends { hiddenFromOperators: boolean }>(
  rows: T[],
  role: OperatorRole,
) {
  if (isSuperAdmin(role)) return rows;
  return rows.filter((r) => !r.hiddenFromOperators);
}

export async function operatorRoleById(operatorId: string): Promise<OperatorRole | null> {
  const [row] = await getDb()
    .select({ role: operators.role })
    .from(operators)
    .where(eq(operators.id, operatorId))
    .limit(1);
  return row?.role ?? null;
}

export async function loadOperatorSession(
  operatorId: string,
  email: string,
): Promise<AdminSession | null> {
  const role = await operatorRoleById(operatorId);
  if (!role) return null;
  return { operatorId, email, role };
}

export async function loadGrokbotForAdmin(session: AdminSession, grokbotId: string) {
  const [bot] = await getDb().select().from(grokbots).where(eq(grokbots.id, grokbotId)).limit(1);
  if (!bot) {
    return { bot: null, error: NextResponse.json({ error: "Não encontrado." }, { status: 404 }) };
  }
  if (!grokbotVisibleToOperator(bot.hiddenFromOperators, session.role)) {
    return { bot: null, error: NextResponse.json({ error: "Não encontrado." }, { status: 404 }) };
  }
  return { bot, error: null };
}