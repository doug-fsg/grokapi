import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { dashboards, grokbots } from "@/lib/db/schema";
import { readDashboardSession } from "@/lib/auth/session";
import { loadReliableDashboardAnalytics } from "@/lib/dashboard/analytics/load";
import { resolveDashboardMonth } from "@/lib/dashboard/resolve-month";
import { dashboardKpis } from "@/lib/dashboard/stats";
import { DashboardGate } from "@/components/dashboard/gate";
import { DashboardView } from "@/components/dashboard/view";

export default async function ClientDashboard({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mes?: string }>;
}) {
  const { slug } = await params;
  const { mes } = await searchParams;
  const [dash] = await getDb().select().from(dashboards).where(eq(dashboards.slug, slug)).limit(1);
  if (!dash) {
    return (
      <div className="p-10 text-center text-[var(--grokbott-text-secondary)]">
        Dashboard não encontrado.
      </div>
    );
  }
  const session = await readDashboardSession(slug);
  if (!session) {
    return <DashboardGate slug={slug} />;
  }
  const [bot] = await getDb()
    .select()
    .from(grokbots)
    .where(eq(grokbots.id, dash.grokbotId))
    .limit(1);
  const period = await resolveDashboardMonth(dash.grokbotId, mes);
  const [kpis, analytics] = await Promise.all([
    dashboardKpis(dash.grokbotId, period),
    loadReliableDashboardAnalytics(dash.grokbotId, period),
  ]);
  return (
    <DashboardView
      slug={slug}
      name={bot?.name ?? "Conta"}
      kpis={kpis}
      analytics={analytics}
      period={period}
    />
  );
}
