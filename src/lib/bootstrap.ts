import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { operators, type OperatorRole } from "@/lib/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { nowIso } from "@/lib/utils";

function productionPasswordInvalid(password: string) {
  return process.env.NODE_ENV === "production" && (password.length < 12 || password === "admin1234");
}

async function upsertOperatorFromEnv(email: string, password: string, role: OperatorRole) {
  if (productionPasswordInvalid(password)) {
    throw new Error(`${role === "super_admin" ? "SUPER_ADMIN_PASSWORD" : "ADMIN_PASSWORD"} de produção inválido (12+ chars, não use o default).`);
  }
  const db = getDb();
  const [existing] = await db.select().from(operators).where(eq(operators.email, email)).limit(1);
  if (existing) return;
  await db.insert(operators).values({
    id: crypto.randomUUID(),
    email: email.trim().toLowerCase(),
    passwordHash: await hashPassword(password),
    role,
    createdAt: nowIso(),
  });
}

async function syncOperatorRoleFromEnv(email: string, role: OperatorRole) {
  const db = getDb();
  const [existing] = await db.select().from(operators).where(eq(operators.email, email)).limit(1);
  if (!existing || existing.role === role) return;
  await db.update(operators).set({ role }).where(eq(operators.id, existing.id));
}

/** Cria super admin e operador normal a partir do .env se o e-mail ainda não existir. */
export async function ensureOperatorsFromEnv() {
  const superEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const superPassword = process.env.SUPER_ADMIN_PASSWORD;
  if (superEmail && superPassword) {
    await upsertOperatorFromEnv(superEmail, superPassword, "super_admin");
    await syncOperatorRoleFromEnv(superEmail, "super_admin");
  }
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password && email !== superEmail) {
    await upsertOperatorFromEnv(email, password, "operator");
    await syncOperatorRoleFromEnv(email, "operator");
  }
}

/** @deprecated use ensureOperatorsFromEnv */
export async function ensureAdminOperator() {
  await ensureOperatorsFromEnv();
}

export async function operatorByEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  const [row] = await getDb()
    .select()
    .from(operators)
    .where(eq(operators.email, normalized))
    .limit(1);
  if (row) return row;
  const [legacy] = await getDb()
    .select()
    .from(operators)
    .where(eq(operators.email, email.trim()))
    .limit(1);
  return legacy ?? null;
}