"use client";

import { useCallback, useMemo, useState, type FormEvent } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MP_PANEL = "https://www.mercadopago.com.br/developers/panel/app";
const MP_CREATE = "https://www.mercadopago.com.br/developers/panel/app/create";
const MP_DOCS_SPLIT =
  "https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/prerequisites";

type Connection = { clientId: string; ownerId: string };

type Props = {
  connection: Connection | null;
  callbackUrl: string;
  webhookUrl: string;
  onConnected: (connection: Connection) => void;
  initialStep?: number;
  onClose?: () => void;
};

type Checklist = {
  oauthUrl: boolean;
  webhookUrl: boolean;
  pkce: boolean;
  paymentsEvent: boolean;
};

const checklistLabels: { key: keyof Checklist; label: string }[] = [
  { key: "oauthUrl", label: "Colei a URL de retorno OAuth nas configurações da aplicação." },
  { key: "webhookUrl", label: "Cadastrei a URL de webhook de pagamentos (produção)." },
  { key: "pkce", label: "Ativei PKCE na aplicação." },
  { key: "paymentsEvent", label: "Habilitei o evento Pagamentos no webhook de produção." },
];

function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-2" aria-label={`Passo ${step + 1} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-2 w-2 rounded-full ${
            i === step
              ? "bg-primary"
              : i < step
                ? "bg-[var(--grokbott-success)]"
                : "bg-[var(--grokbott-hairline)]"
          }`}
        />
      ))}
      <span className="text-xs text-[var(--grokbott-text-tertiary)]">
        Passo {step + 1} de {total}
      </span>
    </div>
  );
}

async function copyText(value: string, onDone: () => void) {
  try {
    await navigator.clipboard.writeText(value);
    onDone();
  } catch {
    /* ignore */
  }
}

export function MercadoPagoSetupWizard({
  connection,
  callbackUrl,
  webhookUrl,
  onConnected,
  initialStep = 0,
  onClose,
}: Props) {
  const totalSteps = 4;
  const [step, setStep] = useState(initialStep);
  const [checklist, setChecklist] = useState<Checklist>({
    oauthUrl: false,
    webhookUrl: false,
    pkce: false,
    paymentsEvent: false,
  });
  const [copied, setCopied] = useState<"oauth" | "hook" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const checklistComplete = useMemo(
    () => Object.values(checklist).every(Boolean),
    [checklist],
  );

  const toggleCheck = useCallback((key: keyof Checklist) => {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/settings/mercado-pago", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: fields.get("clientId"),
          clientSecret: fields.get("clientSecret"),
          webhookSecret: fields.get("webhookSecret") || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao verificar a aplicação.");
      onConnected(data as Connection);
      setMessage("Aplicação vinculada. Nos agentes, use Pagamentos → convite do vendedor.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao vincular a aplicação.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <StepDots step={step} total={totalSteps} />

      {step === 0 && (
        <div className="space-y-4">
          <p className="text-sm text-[var(--grokbott-text-secondary)]">
            Configuração <strong>única</strong> da conta ManyTalks que recebe comissão. Depois disso,
            cada cliente só autoriza a conta dele pelo convite no agente.
          </p>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-[var(--grokbott-text-secondary)]">
            <li>Criar aplicação <strong>Checkout Pro</strong> no Mercado Pago.</li>
            <li>Registrar as duas URLs e o webhook (com PKCE e evento Pagamentos).</li>
            <li>Colar Client ID, Client Secret e assinatura do webhook aqui.</li>
          </ol>
          <p className="text-xs text-[var(--grokbott-text-tertiary)]">
            Vendedores precisam atender aos{" "}
            <a href={MP_DOCS_SPLIT} className="underline" target="_blank" rel="noopener noreferrer">
              pré-requisitos do split 1:1
            </a>
            .
          </p>
          <WizardFooter
            primaryLabel="Começar"
            onPrimary={() => setStep(1)}
            onCancel={onClose}
            cancelLabel={connection ? "Fechar" : undefined}
          />
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <p className="text-sm text-[var(--grokbott-text-secondary)]">
            Na conta que recebe a comissão, crie uma aplicação <strong>Checkout Pro</strong> em
            produção.
          </p>
          <Button type="button" variant="outline" asChild>
            <a href={MP_CREATE} target="_blank" rel="noopener noreferrer">
              Criar aplicação no Mercado Pago
              <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
          </Button>
          <p className="text-xs text-[var(--grokbott-text-tertiary)]">
            Já tem uma app? Abra em{" "}
            <a href={MP_PANEL} className="underline" target="_blank" rel="noopener noreferrer">
              Suas integrações
            </a>
            .
          </p>
          <WizardFooter
            primaryLabel="Próximo: URLs e webhook"
            onPrimary={() => setStep(2)}
            onBack={() => setStep(0)}
          />
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <p className="text-sm text-[var(--grokbott-text-secondary)]">
            Na aplicação, em <strong>URLs de redirecionamento</strong> e <strong>Webhooks</strong>,
            cadastre exatamente estes endereços:
          </p>
          <UrlCopyRow
            id="mp-oauth-callback"
            label="URL de retorno OAuth"
            value={callbackUrl}
            copied={copied === "oauth"}
            onCopy={() => {
              void copyText(callbackUrl, () => {
                setCopied("oauth");
                setTimeout(() => setCopied(null), 2000);
              });
            }}
          />
          <UrlCopyRow
            id="mp-hook-url"
            label="URL de webhook de pagamentos"
            value={webhookUrl}
            copied={copied === "hook"}
            onCopy={() => {
              void copyText(webhookUrl, () => {
                setCopied("hook");
                setTimeout(() => setCopied(null), 2000);
              });
            }}
          />
          <fieldset className="space-y-2 rounded-md border border-[var(--grokbott-hairline)] p-3">
            <legend className="px-1 text-xs font-medium text-[var(--grokbott-text-secondary)]">
              Confirme no painel do Mercado Pago
            </legend>
            <ul className="space-y-2">
              {checklistLabels.map(({ key, label }) => (
                <li key={key}>
                  <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={checklist[key]}
                      onChange={() => toggleCheck(key)}
                    />
                    <span>{label}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <WizardFooter
            primaryLabel="Próximo: credenciais"
            onPrimary={() => setStep(3)}
            onBack={() => setStep(1)}
            primaryDisabled={!checklistComplete}
            primaryHint={
              checklistComplete ? undefined : "Marque todos os itens após configurar no Mercado Pago."
            }
          />
        </div>
      )}

      {step === 3 && (
        <form className="space-y-4" onSubmit={submit}>
          <p className="text-sm text-[var(--grokbott-text-secondary)]">
            Em <strong>Suas integrações → Credenciais de produção</strong>, copie o Client ID e o
            Client Secret. No webhook de produção, copie a <strong>assinatura secreta</strong>.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="mp-wiz-client-id">Client ID</Label>
              <Input
                id="mp-wiz-client-id"
                name="clientId"
                inputMode="numeric"
                required
                defaultValue={connection?.clientId}
                readOnly={Boolean(connection)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mp-wiz-client-secret">Client Secret</Label>
              <Input
                id="mp-wiz-client-secret"
                name="clientSecret"
                type="password"
                autoComplete="new-password"
                required
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label htmlFor="mp-wiz-webhook-secret">Assinatura secreta do webhook</Label>
              <Input
                id="mp-wiz-webhook-secret"
                name="webhookSecret"
                type="password"
                autoComplete="new-password"
                required={!connection}
                placeholder={connection ? "Deixe em branco para manter a assinatura atual" : undefined}
              />
            </div>
          </div>
          {message && (
            <p role="status" className="text-sm text-[var(--grokbott-success)]">
              {message}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-[var(--grokbott-danger)]">
              {error}
            </p>
          )}
          <WizardFooter
            primaryLabel={busy ? "Verificando…" : "Vincular aplicação"}
            primaryType="submit"
            primaryDisabled={busy}
            onBack={() => setStep(2)}
            onCancel={onClose}
            cancelLabel={connection && message ? "Fechar" : undefined}
          />
        </form>
      )}
    </div>
  );
}

function UrlCopyRow({
  id,
  label,
  value,
  copied,
  onCopy,
}: {
  id: string;
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input id={id} readOnly value={value} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
        <Button type="button" size="icon" variant="outline" onClick={onCopy} title="Copiar">
          {copied ? <Check className="h-4 w-4 text-[var(--grokbott-success)]" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}

function WizardFooter(props: {
  primaryLabel: string;
  onPrimary?: () => void;
  primaryType?: "button" | "submit";
  primaryDisabled?: boolean;
  primaryHint?: string;
  onBack?: () => void;
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  return (
    <div className="space-y-2 pt-1">
      {props.primaryHint && (
        <p className="text-xs text-[var(--grokbott-text-tertiary)]">{props.primaryHint}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {props.onBack && (
          <Button type="button" variant="ghost" onClick={props.onBack}>
            Voltar
          </Button>
        )}
        {props.onCancel && props.cancelLabel && (
          <Button type="button" variant="ghost" onClick={props.onCancel}>
            {props.cancelLabel}
          </Button>
        )}
        <Button
          type={props.primaryType ?? "button"}
          disabled={props.primaryDisabled}
          onClick={props.primaryType === "submit" ? undefined : props.onPrimary}
        >
          {props.primaryLabel}
        </Button>
      </div>
    </div>
  );
}