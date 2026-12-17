import { NextResponse } from "next/server";
import { adminGrokbotGuard, fail } from "@/lib/admin/http";
import { crmForBot } from "@/lib/crm/store";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { error } = await adminGrokbotGuard(id);
  if (error) return error;

  const url = new URL(req.url);
  const view = url.searchParams.get("view") === "actions" ? "actions" : "leads";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(100, Math.max(10, Number(url.searchParams.get("limit") ?? "25") || 25));
  const leadId = url.searchParams.get("lead_id");

  const crm = crmForBot(id);
  if (view === "actions") {
    const data = await crm.listActions(page, pageSize, leadId);
    return NextResponse.json({ view: "actions", page, pageSize, ...data });
  }
  const data = await crm.listLeads(page, pageSize);
  return NextResponse.json({ view: "leads", page, pageSize, ...data });
}