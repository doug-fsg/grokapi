import { and, eq } from "drizzle-orm";
import { encryptSecret } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { mercadoPagoApp } from "@/lib/db/payments-schema";
import { mercadoPago, providerId, type OAuthToken } from "./mercado-pago";

const APP_KEY = "marketplace";

export async function getMarketplace() {
  const [row] = await getDb().select().from(mercadoPagoApp)
    .where(eq(mercadoPagoApp.id, APP_KEY)).limit(1);
  return row ?? null;
}

export async function connectMarketplace(input: { clientId: string; clientSecret: string; webhookSecret?: string }) {
  const current = await getMarketplace();
  if (current && current.clientId !== input.clientId) {
    throw new Error("Use o Client ID da aplicação já vinculada. Alterar a aplicação exige desvincular os vendedores.");
  }
  if (!input.webhookSecret && !current) throw new Error("Informe a assinatura secreta do webhook.");

  const token = await mercadoPago<OAuthToken>("/oauth/token", {
    body: { grant_type: "client_credentials", client_id: input.clientId, client_secret: input.clientSecret },
  });
  if (!token.access_token || token.live_mode === false) {
    throw new Error("Use as credenciais de produção da aplicação da sua conta.");
  }
  const ownerId = providerId(token.user_id) || providerId(
    (await mercadoPago<{ id?: number | string }>("/users/me", { token: token.access_token })).id,
  );
  if (!ownerId || (current && current.ownerId !== ownerId)) {
    throw new Error("O Mercado Pago não confirmou a conta titular da aplicação vinculada.");
  }

  const clientSecretEnc = encryptSecret(input.clientSecret);
  const webhookSecretEnc = input.webhookSecret
    ? encryptSecret(input.webhookSecret)
    : current!.webhookSecretEnc;
  const [saved] = await getDb().insert(mercadoPagoApp).values({
    id: APP_KEY, clientId: input.clientId, ownerId, clientSecretEnc, webhookSecretEnc,
  }).onConflictDoUpdate({
    target: mercadoPagoApp.id,
    set: { clientSecretEnc, ...(input.webhookSecret ? { webhookSecretEnc } : {}) },
    setWhere: and(eq(mercadoPagoApp.clientId, input.clientId), eq(mercadoPagoApp.ownerId, ownerId)),
  }).returning({ ownerId: mercadoPagoApp.ownerId });
  if (!saved || saved.ownerId !== ownerId) throw new Error("A aplicação vinculada foi alterada. Recarregue a página.");
  return { clientId: input.clientId, ownerId };
}
