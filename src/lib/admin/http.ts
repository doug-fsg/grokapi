import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/auth/session";
import {
  loadGrokbotForAdmin,
  loadOperatorSession,
  type AdminSession,
} from "@/lib/admin/operator-access";
import type { grokbots } from "@/lib/db/schema";

type GrokbotRow = typeof grokbots.$inferSelect;

export async function adminGuard(): Promise<
  | { session: AdminSession; error: null }
  | { session: null; error: NextResponse }
> {
  const raw = await readAdminSession();
  if (!raw) {
    return { session: null, error: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  }
  const session = await loadOperatorSession(raw.operatorId, raw.email);
  if (!session) {
    return { session: null, error: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  }
  return { session, error: null };
}

export async function superAdminGuard(): Promise<
  | { session: AdminSession; error: null }
  | { session: null; error: NextResponse }
> {
  const base = await adminGuard();
  if (base.error) return base;
  if (base.session.role !== "super_admin") {
    return {
      session: null,
      error: NextResponse.json({ error: "Somente super admin." }, { status: 403 }),
    };
  }
  return base;
}

export async function adminGrokbotGuard(grokbotId: string): Promise<
  | { session: AdminSession; bot: GrokbotRow; error: null }
  | { session: AdminSession | null; bot: null; error: NextResponse }
> {
  const base = await adminGuard();
  if (base.error) return { session: null, bot: null, error: base.error };
  const access = await loadGrokbotForAdmin(base.session, grokbotId);
  if (access.error) return { session: base.session, bot: null, error: access.error };
  return { session: base.session, bot: access.bot!, error: null };
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}