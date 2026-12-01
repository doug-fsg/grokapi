import { Card } from "@/components/ui/card";

export default async function ConnectedPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const connected = status === "success";
  return (
    <Card className="space-y-3 p-6 sm:p-8">
      <h1 className="font-display text-2xl font-semibold">{connected ? "Conta conectada" : "Conexão pendente"}</h1>
      <p className="text-sm leading-relaxed text-[var(--grokbott-text-secondary)]">
        {connected
          ? "A conta do Mercado Pago foi vinculada. Avise quem enviou o convite para publicar a configuração."
          : "Abra o convite novamente e autorize com a conta vendedora. Se o link tiver vencido, solicite outro ao operador."}
      </p>
    </Card>
  );
}
