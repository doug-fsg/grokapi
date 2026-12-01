import { Card } from "@/components/ui/card";

export default function PaymentReturnPage() {
  return (
    <Card className="space-y-3 p-6 sm:p-8">
      <h1 className="font-display text-2xl font-semibold">Acompanhe seu pagamento</h1>
      <p className="text-sm leading-relaxed text-[var(--grokbott-text-secondary)]">
        Consulte o resultado na conversa onde recebeu o link. A confirmação depende do retorno do provedor de pagamento.
      </p>
    </Card>
  );
}
