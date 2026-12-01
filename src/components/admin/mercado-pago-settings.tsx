"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MercadoPagoSetupWizard } from "@/components/admin/mercado-pago-setup-wizard";

type Connection = { clientId: string; ownerId: string };

export function MercadoPagoSettings({ connection, callbackUrl, webhookUrl }: {
  connection: Connection | null;
  callbackUrl: string;
  webhookUrl: string;
}) {
  const [connected, setConnected] = useState(connection);
  const [wizardOpen, setWizardOpen] = useState(!connection);
  const [wizardStep, setWizardStep] = useState(0);

  function startWizard(step = 0) {
    setWizardStep(step);
    setWizardOpen(true);
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold">Mercado Pago</h2>
          <p className="text-sm text-[var(--grokbott-text-secondary)]">
            {connected
              ? `Comissões na conta #${connected.ownerId} (Client ID ${connected.clientId}).`
              : "Assistente para vincular a aplicação Checkout Pro que recebe as comissões."}
          </p>
        </div>
        {connected && !wizardOpen && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => startWizard(2)}>
              Rever URLs
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => startWizard(3)}>
              Atualizar credenciais
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => startWizard(0)}>
              Ver guia completo
            </Button>
          </div>
        )}
      </div>

      {connected && !wizardOpen && (
        <p role="status" className="text-sm text-[var(--grokbott-success)]">
          Aplicação vinculada. Nos agentes, abra Pagamentos → gere o convite para o vendedor.
        </p>
      )}

      {(!connected || wizardOpen) && (
        <MercadoPagoSetupWizard
          connection={connected}
          callbackUrl={callbackUrl}
          webhookUrl={webhookUrl}
          initialStep={wizardStep}
          onConnected={(next) => {
            setConnected(next);
            setWizardOpen(false);
          }}
          onClose={() => setWizardOpen(false)}
        />
      )}

      {connected && wizardOpen && (
        <Button type="button" variant="ghost" size="sm" onClick={() => setWizardOpen(false)}>
          Fechar assistente
        </Button>
      )}
    </Card>
  );
}