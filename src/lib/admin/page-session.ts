import { readAdminSession } from "@/lib/auth/session";
import { loadOperatorSession, type AdminSession } from "@/lib/admin/operator-access";

export async function getAdminPageSession(): Promise<AdminSession | null> {
  const raw = await readAdminSession();
  if (!raw) return null;
  return loadOperatorSession(raw.operatorId, raw.email);
}