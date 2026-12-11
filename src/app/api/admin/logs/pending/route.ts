import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { grokbots, pendingRelayTurns } from "@/lib/db/schema";
import { adminGuard } from "@/lib/admin/http";
import { filterGrokbotsForSession } from "@/lib/admin/operator-access";
import { REPLY_OVERDUE_MAX } from "@/lib/runtime/reply-overdue-config";

export async function GET(req: Request) {
  const { session, error } = await adminGuard();
  if (error) return error;
  const visibleIds = new Set(
    filterGrokbotsForSession(await getDb().select().from(grokbots), session.role).map((b) => b.id),
  );

  const url = new URL(req.url);
  const grokbotId = url.searchParams.get("grokbotId")?.trim() || "";
  const conversationId = url.searchParams.get("conversationId")?.trim() || "";
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 40) || 40, 80);

  const db = getDb();
  const conditions = [eq(pendingRelayTurns.status, "pending")];
  if (grokbotId) conditions.push(eq(pendingRelayTurns.grokbotId, grokbotId));
  if (conversationId) conditions.push(eq(pendingRelayTurns.conversationId, conversationId));

  const rows = await db
    .select({
      id: pendingRelayTurns.id,
      grokbotId: pendingRelayTurns.grokbotId,
      conversationId: pendingRelayTurns.conversationId,
      inboundMessageId: pendingRelayTurns.inboundMessageId,
      contentPreview: pendingRelayTurns.contentPreview,
      forwardedAt: pendingRelayTurns.forwardedAt,
      nudgeCount: pendingRelayTurns.nudgeCount,
      nextNudgeAt: pendingRelayTurns.nextNudgeAt,
      contactName: pendingRelayTurns.contactName,
      botName: grokbots.name,
    })
    .from(pendingRelayTurns)
    .leftJoin(grokbots, eq(pendingRelayTurns.grokbotId, grokbots.id))
    .where(and(...conditions))
    .orderBy(desc(pendingRelayTurns.forwardedAt))
    .limit(limit);

  return NextResponse.json({
    pending: rows.filter((r) => visibleIds.has(r.grokbotId)).map((r) => ({
      ...r,
      nudge_max: REPLY_OVERDUE_MAX,
      attempt_label:
        r.nudgeCount >= REPLY_OVERDUE_MAX
          ? "esgotado"
          : `${r.nudgeCount} lembrete(s) · próximo em ${r.nextNudgeAt ?? "—"}`,
    })),
    limit,
  });
}