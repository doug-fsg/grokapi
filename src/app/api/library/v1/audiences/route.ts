import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { grokbots } from "@/lib/db/schema";
import { resolveRuntimeToken } from "@/lib/library/runtime-auth";
import { buildRuntimeAudiencesIndex } from "@/lib/recovery/audience-library";
import { rateLimitFixed } from "@/lib/rate-limit";

const LIMIT = 60;
const WINDOW_MS = 60_000;

export async function GET(req: Request) {
  const tokenRow = await resolveRuntimeToken(req);
  if (!tokenRow) {
    return NextResponse.json({ error: "token inválido/revogado" }, { status: 401 });
  }
  const rlKey = `audiences:${tokenRow.tokenHash}`;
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

  const body = await buildRuntimeAudiencesIndex(tokenRow.grokbotId);
  return NextResponse.json(body, {
    headers: { "Cache-Control": "private, max-age=30" },
  });
}