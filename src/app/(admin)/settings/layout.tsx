import { SettingsSecondaryNav } from "@/components/chatwoot/settings-secondary-nav";
import { getAdminPageSession } from "@/lib/admin/page-session";
import { isSuperAdmin } from "@/lib/admin/operator-access";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminPageSession();
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <SettingsSecondaryNav superAdmin={Boolean(session && isSuperAdmin(session.role))} />
      <div className="min-w-0 flex-1 overflow-y-auto p-4 md:p-8">{children}</div>
    </div>
  );
}