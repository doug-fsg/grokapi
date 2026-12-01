import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { invitationDetails } from "@/lib/payments/invitations";

export const dynamic = "force-dynamic";

export default async function ConnectSellerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await invitationDetails(token);
  return (
    <Card className="space-y-4 p-6 sm:p-8">
      <h1 className="font-display text-2xl font-semibold">Conectar Mercado Pago</h1>
      {invite ? (
        <>
          <p className="text-sm leading-relaxed text-[var(--grokbott-text-secondary)]">
            Conecte a conta que receberá as vendas do agente <strong>{invite.name}</strong>.
            Você vai autorizar a emissão de cobranças com divisão de comissão na página do Mercado Pago.
          </p>
          <form method="post" action="/api/hooks/mercado-pago/connect">
            <input type="hidden" name="token" value={token} />
            <Button type="submit">Continuar no Mercado Pago</Button>
          </form>
        </>
      ) : (
        <p className="text-sm text-[var(--grokbott-text-secondary)]">
          Este link venceu ou já foi usado. Solicite um novo link a quem enviou o convite.
        </p>
      )}
    </Card>
  );
}
