import { and, eq, isNull, lt, or } from "drizzle-orm";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { mercadoPagoSellers } from "@/lib/db/payments-schema";
import { MercadoPagoError, providerId, sellerGrant, type OAuthToken } from "./mercado-pago";
import { getMarketplace } from "./marketplace";

export async function getSeller(grokbotId: string) {
  const [seller] = await getDb().select().from(mercadoPagoSellers)
    .where(eq(mercadoPagoSellers.grokbotId, grokbotId)).limit(1);
  return seller ?? null;
}

export function sellerCredentials(token: OAuthToken, expectedSeller?: string) {
  const sellerId = providerId(token.user_id);
  if (!sellerId || (expectedSeller && sellerId !== expectedSeller) || token.live_mode === false ||
      !token.access_token || !token.refresh_token ||
      !Number.isSafeInteger(token.expires_in) || token.expires_in! < 60) {
    throw new Error("O Mercado Pago não confirmou as credenciais da conta vendedora.");
  }
  return {
    sellerId,
    accessTokenEnc: encryptSecret(token.access_token),
    refreshTokenEnc: encryptSecret(token.refresh_token),
    expiresAt: Date.now() + token.expires_in! * 1000,
    refreshLock: null,
  };
}

export async function sellerAccess(grokbotId: string, expected?: { seller_id: string; app_id: string }) {
  const [app, seller] = await Promise.all([getMarketplace(), getSeller(grokbotId)]);
  if (!app || !seller || seller.sellerId === app.ownerId ||
      (expected && (seller.sellerId !== expected.seller_id || app.clientId !== expected.app_id))) {
    throw new Error("A conta vendedora do Mercado Pago precisa estar vinculada à configuração publicada.");
  }
  const now = Date.now();
  if (seller.expiresAt > now + 60_000) {
    return { token: decryptSecret(seller.accessTokenEnc), sellerId: seller.sellerId, clientId: app.clientId };
  }

  const db = getDb();
  const lock = now + 30_000;
  const row = and(
    eq(mercadoPagoSellers.grokbotId, grokbotId),
    eq(mercadoPagoSellers.refreshTokenEnc, seller.refreshTokenEnc),
  );
  const [claimed] = await db.update(mercadoPagoSellers).set({ refreshLock: lock })
    .where(and(row, or(isNull(mercadoPagoSellers.refreshLock), lt(mercadoPagoSellers.refreshLock, now))))
    .returning({ id: mercadoPagoSellers.grokbotId });
  if (!claimed) throw new Error("A conexão do Mercado Pago está sendo atualizada. Tente novamente.");
  const claimedRow = and(row, eq(mercadoPagoSellers.refreshLock, lock));
  try {
    const token = await sellerGrant(app, {
      grant_type: "refresh_token",
      refresh_token: decryptSecret(seller.refreshTokenEnc),
    });
    const [saved] = await db.update(mercadoPagoSellers).set(sellerCredentials(token, seller.sellerId))
      .where(claimedRow).returning({ id: mercadoPagoSellers.grokbotId });
    if (!saved) throw new Error("A conexão do Mercado Pago foi atualizada. Tente novamente.");
    return { token: token.access_token!, sellerId: seller.sellerId, clientId: app.clientId };
  } catch (error) {
    await db.update(mercadoPagoSellers).set({ refreshLock: null }).where(claimedRow);
    if (error instanceof MercadoPagoError && (error.status === 400 || error.status === 401)) {
      throw new Error("A autorização do vendedor expirou. Gere um novo link de conexão para o cliente.");
    }
    throw error;
  }
}
