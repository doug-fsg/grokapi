import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { grokbots } from "@/lib/db/schema";
import { resolveRuntimeToken } from "@/lib/library/runtime-auth";
import {
  buildRuntimeAudienceMembersPage,
  RUNTIME_AUDIENCE_PAGE_DEFAULT,
  RUNTIME_AUDIENCE_PAGE_MAX,
} from "@/lib/recovery/audience-library";
import { rateLimitFixed } from "@/lib/rate-limit";

const LIMIT = 120;
const WINDOW_MS = 60_000;

export async function GET(
  req: Request,
  ctx: { params: Promise<{ audienceId: string }> },
) {
  const tokenRow = await resolveRuntimeToken(req);
  if (!tokenRow) {
    return NextResponse.json({ error: "token inválido/revogado" }, { status: 401 });
  }
  const rlKey = `audience-members:${tokenRow.tokenHash}`;
  if (!rateLimitFixed(rlKey, LIMIT, WINDOW_MS)) {
    return NextResponse.json({ error: "rate limit" }, { status: 429 });
  }

  const [bot] = await getDb()
    .select()
    .from(grokbots)
    .where(eq(grokbots.id, tokenRow.grokbotId))
    .limit(1);
  if (!bot?.enabled) {
    return NextResponse.json({ error: "grokbot desabilitado" }, { status: 403 });
  }

  const { audienceId } = await ctx.params;
  const url = new URL(req.url);
  const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
  const limit = Math.min(
    RUNTIME_AUDIENCE_PAGE_MAX,
    Math.max(1, Number(url.searchParams.get("limit")) || RUNTIME_AUDIENCE_PAGE_DEFAULT),
  );

  const page = await buildRuntimeAudienceMembersPage(
    tokenRow.grokbotId,
    audienceId,
    offset,
    limit,
  );
  if (!page) {
    return NextResponse.json({ error: "público não encontrado" }, { status: 404 });
  }

  return NextResponse.json(page, {
    headers: { "Cache-Control": "private, max-age=15" },
  });
}