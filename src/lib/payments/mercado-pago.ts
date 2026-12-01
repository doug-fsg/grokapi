import { decryptSecret } from "@/lib/crypto";
import type { mercadoPagoApp } from "@/lib/db/payments-schema";
import { appUrl } from "@/lib/utils";

const API = "https://api.mercadopago.com";
export const CALLBACK_PATH = "/api/hooks/mercado-pago/oauth";

export function paymentUrl(path: string) {
  const base = new URL(appUrl());
  if (base.protocol !== "https:" || base.username || base.password) {
    throw new Error("Configure NEXT_PUBLIC_APP_URL com a URL HTTPS pública da plataforma.");
  }
  return new URL(path, base);
}

export function providerId(value: unknown) {
  if (typeof value === "number" && !Number.isSafeInteger(value)) return "";
  const id = String(value ?? "");
  return /^[1-9]\d{0,24}$/.test(id) ? id : "";
}

export class MercadoPagoError extends Error {
  constructor(readonly status: number, action: string) {
    super(`Mercado Pago recusou ${action} (HTTP ${status}).`);
  }
}

export async function mercadoPago<T>(path: string, options: { token?: string; body?: object; timeoutMs?: number } = {}) {
  const response = await fetch(`${API}${path}`, {
    method: options.body ? "POST" : "GET",
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
  });
  if (!response.ok) throw new MercadoPagoError(response.status, path === "/oauth/token" ? "a autorização" : "a operação");
  return (await response.json()) as T;
}

export type OAuthToken = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user_id?: string | number;
  live_mode?: boolean;
};

type App = typeof mercadoPagoApp.$inferSelect;

export function sellerGrant(app: App, grant: Record<string, string>) {
  return mercadoPago<OAuthToken>("/oauth/token", {
    body: {
      ...grant,
      client_id: app.clientId,
      client_secret: decryptSecret(app.clientSecretEnc),
    },
  });
}
