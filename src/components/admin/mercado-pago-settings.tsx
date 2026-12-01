"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Connection = { clientId: string; ownerId: string };

export function MercadoPagoSettings({ connection, callbackUrl, webhookUrl }: {
  connection: Connection | null;
  callbackUrl: string;
  webhookUrl: string;
}) {
  const [connected, setConnected] = useState(connection);
  const [editing, setEditing] = useState(!connection);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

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
      setConnected(data);
      setEditing(false);
      setMessage("Aplicação vinculada. Gere convites nos agentes.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao vincular a aplicação.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold">Mercado Pago</h2>
          <p className="text-sm text-[var(--grokbott-text-secondary)]">
            {connected ? `Conta que recebe as comissões: #${connected.ownerId}.` : "Vincule a aplicação Checkout Pro da conta que recebe as comissões."}
          </p>
        </div>
        {connected && !editing && <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>Atualizar credenciais</Button>}
      </div>
      {editing && (
        <form className="space-y-4" onSubmit={submit}>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="mp-oauth-callback">URL de retorno OAuth</Label>
              <Input id="mp-oauth-callback" readOnly value={callbackUrl} onFocus={(event) => event.target.select()} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mp-hook-url">URL de webhook de pagamentos</Label>
              <Input id="mp-hook-url" readOnly value={webhookUrl} onFocus={(event) => event.target.select()} />
            </div>
          </div>
          <p className="text-xs text-[var(--grokbott-text-secondary)]">
            Cadastre as URLs em Suas integrações, ative PKCE e habilite o evento Pagamentos no webhook de produção.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="mp-client-id">Client ID</Label>
              <Input id="mp-client-id" name="clientId" inputMode="numeric" required defaultValue={connected?.clientId} readOnly={Boolean(connected)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mp-client-secret">Client Secret</Label>
              <Input id="mp-client-secret" name="clientSecret" type="password" autoComplete="new-password" required />
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label htmlFor="mp-webhook-secret">Assinatura secreta do webhook</Label>
              <Input id="mp-webhook-secret" name="webhookSecret" type="password" autoComplete="new-password" required={!connected}
                placeholder={connected ? "Deixe em branco para manter a assinatura atual" : undefined} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>{busy ? "Verificando…" : "Vincular aplicação"}</Button>
            {connected && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setEditing(false); setError(""); }}>Cancelar</Button>}
          </div>
        </form>
      )}
      {message && <p role="status" className="text-sm text-[var(--grokbott-success)]">{message}</p>}
      {error && <p role="alert" className="text-sm text-[var(--grokbott-danger)]">{error}</p>}
    </Card>
  );
}
