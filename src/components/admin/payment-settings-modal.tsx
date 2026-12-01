"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { offerFields, PaymentOfferFields, toOffer, type OfferFields } from "./payment-offer-fields";
import { emptyCatalog, type PaymentCatalogDraft, type PaymentOffer } from "@/lib/payments/catalog";
import type { paymentSettingsView } from "@/lib/payments/settings";
import { appUrl } from "@/lib/utils";

type Settings = Awaited<ReturnType<typeof paymentSettingsView>>;
const selectStyle = "h-9 w-full rounded-md border border-input bg-[var(--grokbott-surface-1)] px-3 text-sm";

async function json<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Falha ao carregar pagamentos.");
  return data as T;
}

export function PaymentSettingsModal({ grokbotId, open, onOpenChange, onSaved }: {
  grokbotId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const endpoint = `/api/admin/grokbots/${grokbotId}/payments`;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<PaymentCatalogDraft>(emptyCatalog);
  const [offers, setOffers] = useState<OfferFields[]>([]);
  const [apiKey, setApiKey] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [invite, setInvite] = useState<{ url: string; expires_at: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setSettings(null);
    setError("");
    setMessage("");
    setApiKey("");
    setWebhookSecret("");
    setInvite(null);
    void fetch(endpoint, { signal: controller.signal }).then(json<Settings>).then((data) => {
      setSettings(data);
      setDraft(data.draft);
      setOffers(data.draft.offers.map(offerFields));
    }).catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [endpoint, open]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao atualizar pagamentos.");
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const products = offers.map(toOffer);
      if (products.some((offer) => !offer)) throw new Error("Preencha nome, preço e comissão dos produtos.");
      await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draft: { ...draft, offers: products as PaymentOffer[] },
          asaasApiKey: draft.provider === "asaas" ? apiKey || undefined : undefined,
          asaasWebhookSecret: draft.provider === "asaas" ? webhookSecret || undefined : undefined,
        }),
      }).then(json<Settings>);
      onSaved();
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Pagamentos do agente</DialogTitle>
          <DialogDescription>Configure a conta vendedora e os produtos que o Grok pode cobrar. Publique para colocar o catálogo em uso.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-[var(--grokbott-danger)]">{error}</p>}
        {message && <p role="status" className="text-sm text-[var(--grokbott-success)]">{message}</p>}
        {!settings && !error && <p role="status" className="text-sm text-[var(--grokbott-text-secondary)]">Carregando pagamentos…</p>}
        {settings && (
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="payment-provider">Provedor</Label>
              <select className={selectStyle} id="payment-provider" value={draft.provider}
                onChange={(event) => setDraft({ ...draft, provider: event.target.value as PaymentCatalogDraft["provider"] })}>
                <option value="disabled">Desativado</option>
                <option value="mercado_pago">Mercado Pago</option>
                <option value="asaas">Asaas</option>
              </select>
            </div>
            {draft.provider === "mercado_pago" && (
              <section className="space-y-3 rounded-md border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Conta vendedora</h3>
                    <p className="text-xs text-[var(--grokbott-text-secondary)]">
                      {settings.seller_id ? `Conta #${settings.seller_id} conectada.` : "Aguardando autorização do cliente."}
                    </p>
                  </div>
                  {settings.marketplace_connected ? (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="outline" disabled={busy}
                        onClick={() => void run(async () => {
                          setInvite(await fetch(`${endpoint}/invite`, { method: "POST" }).then(json<{ url: string; expires_at: string }>));
                        })}>{settings.seller_id ? "Gerar link de reconexão" : "Gerar link de conexão"}</Button>
                      <Button type="button" size="sm" variant="ghost" disabled={busy}
                        onClick={() => void run(async () => {
                          setSettings(await fetch(endpoint).then(json<Settings>));
                        })}>Atualizar situação</Button>
                    </div>
                  ) : <Link className="text-sm underline" href="/settings">Vincular aplicação nas configurações</Link>}
                </div>
                {invite && (
                  <div className="space-y-1">
                    <Label htmlFor="seller-invite">Link para enviar ao cliente</Label>
                    <div className="flex gap-2">
                      <Input id="seller-invite" value={invite.url} readOnly onFocus={(event) => event.target.select()} />
                      <Button type="button" size="sm" variant="outline" onClick={() => void run(async () => {
                        await navigator.clipboard.writeText(invite.url);
                        setMessage("Link copiado.");
                      })}>Copiar</Button>
                    </div>
                    <p className="text-xs text-[var(--grokbott-text-secondary)]">Uso único. Expira em 24 horas. Gerar outro link invalida o anterior.</p>
                  </div>
                )}
              </section>
            )}
            {draft.provider === "asaas" && (
              <section className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="asaas-environment">Ambiente</Label>
                  <select id="asaas-environment" className={selectStyle} value={draft.asaas_environment}
                    onChange={(event) => setDraft({ ...draft, asaas_environment: event.target.value === "production" ? "production" : "sandbox" })}>
                    <option value="sandbox">Sandbox</option><option value="production">Produção</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="asaas-wallet">Wallet ID de quem recebe o split</Label>
                  <Input id="asaas-wallet" value={draft.asaas_wallet_id} maxLength={100}
                    onChange={(event) => setDraft({ ...draft, asaas_wallet_id: event.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="asaas-key">Chave da conta vendedora</Label>
                  <Input id="asaas-key" value={apiKey} type="password" autoComplete="new-password"
                    placeholder={settings.asaas_key_configured ? "Chave cadastrada" : undefined} onChange={(event) => setApiKey(event.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="asaas-webhook-token">Token de webhook</Label>
                  <Input id="asaas-webhook-token" value={webhookSecret} type="password" autoComplete="new-password"
                    placeholder={settings.asaas_webhook_configured ? "Token cadastrado" : "Mínimo de 32 caracteres"} onChange={(event) => setWebhookSecret(event.target.value)} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="asaas-checkout-hook">URL de webhook do checkout</Label>
                  <Input id="asaas-checkout-hook" readOnly value={`${appUrl()}/api/hooks/asaas-checkout/${grokbotId}`} onFocus={(event) => event.target.select()} />
                  <p className="text-xs text-[var(--grokbott-text-secondary)]">No Asaas, habilite os eventos de checkout pago, cancelado e vencido. O percentual incide sobre o valor líquido de taxas.</p>
                </div>
              </section>
            )}
            {draft.provider !== "disabled" && (
              <section className="space-y-4">
                <h3 className="text-sm font-semibold">Catálogo de cobrança</h3>
                {offers.map((fields, index) => (
                  <PaymentOfferFields key={fields.id} fields={fields} index={index} provider={draft.provider as "mercado_pago" | "asaas"}
                    onChange={(next) => setOffers((previous) => previous.map((offer) => offer.id === next.id ? next : offer))}
                    onRemove={() => setOffers((previous) => previous.filter((offer) => offer.id !== fields.id))} />
                ))}
                <Button type="button" variant="outline" size="sm" disabled={offers.length >= 30}
                  onClick={() => setOffers((previous) => [...previous, { id: crypto.randomUUID(), name: "", description: "", amount: "", splitType: "percentage", splitValue: "" }])}>
                  <Plus aria-hidden="true" className="size-4" /> Adicionar produto
                </Button>
              </section>
            )}
            <DialogFooter className="border-t border-border pt-3">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button type="submit" disabled={busy}>{busy ? "Aguarde…" : "Salvar pagamentos"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
