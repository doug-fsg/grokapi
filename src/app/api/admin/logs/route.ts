import { and, desc, eq, like, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { actionLogs, grokbots } from "@/lib/db/schema";
import { adminGuard, adminGrokbotGuard, fail } from "@/lib/admin/http";
import { filterGrokbotsForSession } from "@/lib/admin/operator-access";
import { logRowSummary } from "@/lib/logs/summary";

export async function GET(req: Request) {
  const { session, error } = await adminGuard();
  if (error) return error;

  const url = new URL(req.url);
  const grokbotId = url.searchParams.get("grokbotId")?.trim() || "";
  if (grokbotId) {
    const access = await adminGrokbotGuard(grokbotId);
    if (access.error) return access.error;
  }
  const conversationId = url.searchParams.get("conversationId")?.trim() || "";
  const kind = url.searchParams.get("kind")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || "";
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 100) || 100, 300);

  const db = getDb();
  const conditions = [];
  if (grokbotId) conditions.push(eq(actionLogs.grokbotId, grokbotId));
  if (conversationId) conditions.push(eq(actionLogs.conversationId, conversationId));
  if (kind) {
    if (kind === "tools") conditions.push(like(actionLogs.kind, "tool%"));
    else if (kind === "errors")
      conditions.push(like(actionLogs.kind, "%error%"));
    else if (kind === "nudge") conditions.push(like(actionLogs.kind, "nudge:%"));
    else if (kind === "turn") conditions.push(like(actionLogs.kind, "turn:%"));
    else if (kind === "relay")
      conditions.push(like(actionLogs.kind, "forward%"));
    else if (kind === "responses")
      conditions.push(
        or(eq(actionLogs.kind, "turn:resolved"), like(actionLogs.kind, "tool:send_reply")),
      );
    else if (kind === "crm")
      conditions.push(
        or(
          eq(actionLogs.kind, "tool:update_lead"),
          eq(actionLogs.kind, "tool:log_lead_action"),
        ),
      );
    else conditions.push(eq(actionLogs.kind, kind));
  }
  if (q) {
    const safe = q.replace(/[%_]/g, "");
    if (safe) conditions.push(like(actionLogs.payloadRedacted, `%${safe}%`));
  }

  const where = conditions.length ? and(...conditions) : undefined;
  const rows = await db
    .select({
      id: actionLogs.id,
      grokbotId: actionLogs.grokbotId,
      conversationId: actionLogs.conversationId,
      kind: actionLogs.kind,
      payloadRedacted: actionLogs.payloadRedacted,
      createdAt: actionLogs.createdAt,
      botName: grokbots.name,
      accountId: grokbots.manytalksAccountId,
    })
    .from(actionLogs)
    .leftJoin(grokbots, eq(actionLogs.grokbotId, grokbots.id))
    .where(where)
    .orderBy(desc(actionLogs.createdAt))
    .limit(limit);

  const visibleIds = new Set(
    filterGrokbotsForSession(
      await db.select().from(grokbots),
      session.role,
    ).map((b) => b.id),
  );
  const logs = rows
    .filter((r) => visibleIds.has(r.grokbotId))
    .map((r) => ({
      ...r,
      summary: logRowSummary(r.kind, r.payloadRedacted),
    }));

  const bots = (await db
    .select({
      id: grokbots.id,
      name: grokbots.name,
      manytalksAccountId: grokbots.manytalksAccountId,
    })
    .from(grokbots)).filter((b) => visibleIds.has(b.id));

  return NextResponse.json({ logs, bots, limit });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const grokbotId = url.searchParams.get("grokbotId")?.trim();
  if (!grokbotId) return fail("Informe grokbotId para limpar logs.", 400);
  const { error } = await adminGrokbotGuard(grokbotId);
  if (error) return error;
  const db = getDb();
  await db.delete(actionLogs).where(eq(actionLogs.grokbotId, grokbotId));
  return NextResponse.json({ ok: true });
}