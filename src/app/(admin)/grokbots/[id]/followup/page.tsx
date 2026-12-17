import { FollowupCrmPage } from "@/components/admin/followup-crm-page";

export default async function FollowupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FollowupCrmPage grokbotId={id} />;
}