import { NextResponse } from "next/server";
import { loadDashboardBot, loadDashboardManytalks } from "@/lib/dashboard/context";
import { queryBotAttendedConversations } from "@/lib/dashboard/query-bot-attended";
import { rateLimitFixed } from "@/lib/rate-limit";

const WINDOW_MS = 60_000;
const LIMIT = 60;

export async function GET(
  req: Request,
  ctx: { params: Promise<{ slug: string }> },
) {
  const { slug } = await ctx.params;
  const rlKey = `dash-conv:${slug}`;
  if (!rateLimitFixed(rlKey, LIMIT, WINDOW_MS)) {
    return NextResponse.json(
      { error: "Muitas consultas. Aguarde um momento e atualize." },
      { status: 429 },
    );
  }

  const loaded = await loadDashboardBot(slug);
  if (loaded === "unauth") {
    return NextResponse.json({ error: "Faça login no dashboard." }, { status: 401 });
  }
  if (loaded === "not_found") {
    return NextResponse.json({ error: "Dashboard não encontrado." }, { status: 404 });
  }

  const url = new URL(req.url);
  const page = Number(url.searchParams.get("page") ?? "1");
  const pageSize = Number(url.searchParams.get("pageSize") ?? "20");
  const q = url.searchParams.get("q") ?? "";
  const statusRaw = (url.searchParams.get("status") ?? "all").toLowerCase();
  const status =
    statusRaw === "open" ||
    statusRaw === "resolved" ||
    statusRaw === "pending" ||
    statusRaw === "all"
      ? statusRaw
      : "all";
  const stage = url.searchParams.get("stage") ?? "";
  const inboxRaw = url.searchParams.get("inboxId");
  const inboxId =
    inboxRaw != null && inboxRaw !== "" && Number.isFinite(Number(inboxRaw))
      ? Number(inboxRaw)
      : null;

  const withToken = await loadDashboardManytalks(slug);
  const client = typeof withToken === "object" ? withToken.client : null;
  const data = await queryBotAttendedConversations(
    loaded,
    { page, pageSize, q, status, stage, inboxId },
    client,
  );

  return NextResponse.json({
    ...data,
    kanbanStages: loaded.kanbanStages,
    inboxOptions: loaded.inboxOptions,
  });
}