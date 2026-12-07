import { eq } from "drizzle-orm";
import { readDashboardSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import {
  dashboards,
  grokbots,
  grokbotsConfig,
  grokbotsInboxes,
  grokbotsSecrets,
} from "@/lib/db/schema";
import { emptyKanban } from "@/lib/defaults";
import { createManytalksClient } from "@/lib/manytalks/client";
import { manytalksTokenFromEnc } from "@/lib/manytalks/token";
import { jsonParse } from "@/lib/utils";

export type DashboardBotContext = {
  grokbotId: string;
  slug: string;
  botName: string;
  manytalksBase: string;
  accountId: number;
  inboxOptions: { id: number; name: string | null }[];
  kanbanStages: string[];
};

export type DashboardManytalksContext = DashboardBotContext & {
  client: ReturnType<typeof createManytalksClient>;
};

async function loadDashboardSessionBot(slug: string) {
  const session = await readDashboardSession(slug);
  if (!session) return "unauth" as const;

  const db = getDb();
  const [dash] = await db.select().from(dashboards).where(eq(dashboards.slug, slug)).limit(1);
  if (!dash || dash.grokbotId !== session.grokbotId) return "not_found" as const;

  const [bot] = await db.select().from(grokbots).where(eq(grokbots.id, dash.grokbotId)).limit(1);
  if (!bot) return "not_found" as const;

  const inboxes = await db
    .select({ inboxId: grokbotsInboxes.inboxId, inboxName: grokbotsInboxes.inboxName })
    .from(grokbotsInboxes)
    .where(eq(grokbotsInboxes.grokbotId, bot.id));

  const [cfg] = await db
    .select({ kanbanJson: grokbotsConfig.kanbanJson })
    .from(grokbotsConfig)
    .where(eq(grokbotsConfig.grokbotId, bot.id))
    .limit(1);
  const kanban = jsonParse(cfg?.kanbanJson, emptyKanban());

  const base: DashboardBotContext = {
    grokbotId: bot.id,
    slug,
    botName: bot.name,
    manytalksBase: bot.manytalksBase,
    accountId: bot.manytalksAccountId,
    inboxOptions: inboxes.map((i) => ({ id: i.inboxId, name: i.inboxName })),
    kanbanStages: (kanban.stages_allowed ?? []).filter(Boolean),
  };
  return { bot, base };
}

export async function loadDashboardBot(
  slug: string,
): Promise<DashboardBotContext | "unauth" | "not_found"> {
  const loaded = await loadDashboardSessionBot(slug);
  if (loaded === "unauth" || loaded === "not_found") return loaded;
  return loaded.base;
}

export async function loadDashboardManytalks(
  slug: string,
): Promise<DashboardManytalksContext | "unauth" | "not_found" | "no_token"> {
  const loaded = await loadDashboardSessionBot(slug);
  if (loaded === "unauth" || loaded === "not_found") return loaded;

  const [secrets] = await getDb()
    .select()
    .from(grokbotsSecrets)
    .where(eq(grokbotsSecrets.grokbotId, loaded.bot.id))
    .limit(1);
  const token = manytalksTokenFromEnc(secrets?.manytalksTokenEnc);
  if (!token) return "no_token";

  const client = createManytalksClient({
    base: loaded.bot.manytalksBase,
    accountId: loaded.bot.manytalksAccountId,
    token,
  });

  return { ...loaded.base, client };
}