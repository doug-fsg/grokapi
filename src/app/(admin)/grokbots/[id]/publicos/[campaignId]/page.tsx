import { redirect } from "next/navigation";

export default async function AudienceRoot({
  params,
}: {
  params: Promise<{ id: string; campaignId: string }>;
}) {
  const { id, campaignId } = await params;
  redirect(`/grokbots/${id}/publicos/${campaignId}/filtros`);
}