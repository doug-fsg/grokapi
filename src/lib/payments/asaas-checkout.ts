import type { PaymentOffer } from "./catalog";
import { paymentUrl } from "./mercado-pago";
import type { AsaasEnv } from "@/lib/asaas/client";

const asaasHosts: Record<AsaasEnv, { api: string; checkout: string }> = {
  production: { api: "https://api.asaas.com", checkout: "https://asaas.com" },
  sandbox: { api: "https://api-sandbox.asaas.com", checkout: "https://sandbox.asaas.com" },
};

async function request<T>(environment: AsaasEnv, key: string, path: string, body?: object): Promise<T> {
  const res = await fetch(`${asaasHosts[environment].api}/v3${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      access_token: key, "Content-Type": "application/json", Accept: "application/json",
      "User-Agent": "ManyTalksBot/1.0",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Asaas recusou a operação (HTTP ${res.status}).`);
  return (await res.json()) as T;
}

export async function asaasWallet(environment: AsaasEnv, key: string) {
  const result = await request<{ data?: { id?: string }[]; walletId?: string }>(environment, key, "/wallets/");
  const id = result.data?.[0]?.id ?? result.walletId;
  if (!id || !/^[a-z0-9_-]{8,100}$/i.test(id)) throw new Error("O Asaas não confirmou a carteira emissora.");
  return id;
}

export async function createAsaasCheckout(input: {
  environment: AsaasEnv;
  key: string;
  walletId: string;
  offer: PaymentOffer;
  reference: string;
  minutes: number;
}) {
  const { environment, key, walletId, offer, reference, minutes } = input;
  const returnUrl = paymentUrl("/payments/return").href;
  const split = offer.split.type === "fixed"
    ? { fixedValue: offer.split.cents / 100 }
    : { percentualValue: offer.split.basis_points / 100 };
  const result = await request<{ id?: string }>(environment, key, "/checkouts", {
    billingTypes: ["PIX", "CREDIT_CARD"],
    chargeTypes: ["DETACHED"],
    minutesToExpire: minutes,
    externalReference: reference,
    callback: { cancelUrl: returnUrl, expiredUrl: returnUrl, successUrl: returnUrl },
    items: [{ name: offer.name, description: offer.description || offer.name, value: offer.amount_cents / 100, quantity: 1 }],
    splits: [{ walletId, ...split }],
  });
  if (!result.id || !/^[\w-]{8,100}$/.test(result.id)) throw new Error("O Asaas não retornou um checkout válido.");
  const url = new URL("/checkoutSession/show", asaasHosts[environment].checkout);
  url.searchParams.set("id", result.id);
  return { providerId: result.id, url: url.href };
}
