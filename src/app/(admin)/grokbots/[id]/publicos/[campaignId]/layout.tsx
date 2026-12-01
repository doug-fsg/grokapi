import { AudienceWorkspaceShell } from "@/components/admin/audiences/audience-workspace-shell";

export default async function AudienceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string; campaignId: string }>;
}) {
  const { id, campaignId } = await params;
  return (
    <AudienceWorkspaceShell grokbotId={id} campaignId={campaignId}>
      {children}
    </AudienceWorkspaceShell>
  );
}