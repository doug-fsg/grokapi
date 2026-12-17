import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { grokbots } from "@/lib/db/schema";
import { adminGuard, adminGrokbotGuard } from "@/lib/admin/http";
import { filterGrokbotsForSession } from "@/lib/admin/operator-access";
import { listActionsGlobal, listLeadsGlobal } from "@/lib/crm/store";

export async function GET(req: Request) {
  const { session, error } = await adminGuard();
  if (error) return error;

  const url = new URL(req.url);
  const grokbotId = url.searchParams.get("grokbotId")?.trim() || "";
  const conversationId = url.searchParams.get("conversationId")?.trim() || "";
  const view = url.searchParams.get("view") === "actions" ? "actions" : "leads";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(100, Math.max(10, Number(url.searchParams.get("limit") ?? "40") || 40));

  if (grokbotId) {
    const access = await adminGrokbotGuard(grokbotId);
    if (access.error) return access.error;
  }

  const visible = filterGrokbotsForSession(await getDb().select().from(grokbots), session.role);
  let grokbotIds = visible.map((b) => b.id);
  if (grokbotId) grokbotIds = grokbotIds.includes(grokbotId) ? [grokbotId] : [];

  if (view === "actions") {
    const data = await listActionsGlobal({ grokbotIds, page, pageSize, conversationId });
    return NextResponse.json({ view: "actions", page, pageSize, ...data });
  }
  const data = await listLeadsGlobal({ grokbotIds, page, pageSize, conversationId });
  return NextResponse.json({ view: "leads", page, pageSize, ...data });
}