import { PublicosIndex } from "@/components/admin/audiences/publicos-index";

export default async function PublicosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicosIndex grokbotId={id} />;
}