import { SettingsSecondaryNav } from "@/components/chatwoot/settings-secondary-nav";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <SettingsSecondaryNav />
      <div className="min-w-0 flex-1 overflow-y-auto p-4 md:p-8">{children}</div>
    </div>
  );
}