import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { decryptSecret, encryptSecret, hashToken } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { mercadoPagoInvites, mercadoPagoSellers } from "@/lib/db/payments-schema";
import { grokbots } from "@/lib/db/schema";
import { getMarketplace } from "./marketplace";
import { CALLBACK_PATH, paymentUrl, sellerGrant } from "./mercado-pago";
import { getSeller, sellerCredentials } from "./sellers";

export const OAUTH_COOKIE = "mp_connection";
export const OAUTH_TTL_SECONDS = 15 * 60;
const validNonce = (value: string) => /^[A-Za-z0-9_-]{43}$/.test(value);

export async function issueInvitation(grokbotId: string) {
  const [bot, app] = await Promise.all([
    getDb().select({ id: grokbots.id }).from(grokbots).where(eq(grokbots.id, grokbotId)).get(),
    getMarketplace(),
  ]);
  if (!bot) throw new Error("Agente não encontrado.");
  if (!app) throw new Error("Vincule sua aplicação do Mercado Pago nas configurações gerais.");
  const token = randomBytes(32).toString("base64url");
  const url = paymentUrl(`/payments/connect/${token}`);
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  const values = {
    inviteHash: hashToken(token), expiresAt, stateHash: null, stateExpiresAt: null,
    verifierEnc: null, usedAt: null,
  };
  await getDb().insert(mercadoPagoInvites).values({ grokbotId, ...values })
    .onConflictDoUpdate({ target: mercadoPagoInvites.grokbotId, set: values });
  return { url: url.href, expires_at: new Date(expiresAt).toISOString() };
}

export async function invitationDetails(token: string) {
  if (!validNonce(token)) return null;
  const [invite] = await getDb().select({ name: grokbots.name })
    .from(mercadoPagoInvites).innerJoin(grokbots, eq(grokbots.id, mercadoPagoInvites.grokbotId))
    .where(and(
      eq(mercadoPagoInvites.inviteHash, hashToken(token)),
      gt(mercadoPagoInvites.expiresAt, Date.now()),
      isNull(mercadoPagoInvites.usedAt),
    )).limit(1);
  return invite ?? null;
}

export async function beginAuthorization(token: string) {
  if (!validNonce(token)) throw new Error("Link inválido.");
  const app = await getMarketplace();
  if (!app) throw new Error("Mercado Pago indisponível.");
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const now = Date.now();
  const [invite] = await getDb().update(mercadoPagoInvites).set({
    stateHash: hashToken(state),
    stateExpiresAt: now + OAUTH_TTL_SECONDS * 1000,
    verifierEnc: encryptSecret(verifier),
  }).where(and(
    eq(mercadoPagoInvites.inviteHash, hashToken(token)),
    gt(mercadoPagoInvites.expiresAt, now),
    isNull(mercadoPagoInvites.usedAt),
  )).returning({ id: mercadoPagoInvites.grokbotId });
  if (!invite) throw new Error("Link vencido ou já utilizado.");
  const url = new URL("https://auth.mercadopago.com.br/authorization");
  url.search = new URLSearchParams({
    response_type: "code", platform_id: "mp", client_id: app.clientId,
    redirect_uri: paymentUrl(CALLBACK_PATH).href,
    state, code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }).toString();
  return { url, state };
}

export async function finishAuthorization(state: string, code: string) {
  if (!validNonce(state) || !code || code.length > 4096) throw new Error("Autorização inválida.");
  const db = getDb();
  const now = Date.now();
  const [invite] = await db.update(mercadoPagoInvites).set({ stateHash: null, stateExpiresAt: null })
    .where(and(
      eq(mercadoPagoInvites.stateHash, hashToken(state)),
      gt(mercadoPagoInvites.stateExpiresAt, now),
      gt(mercadoPagoInvites.expiresAt, now),
      isNull(mercadoPagoInvites.usedAt),
    )).returning();
  if (!invite?.verifierEnc) throw new Error("Autorização vencida. Abra o convite novamente.");
  const [app, previous] = await Promise.all([getMarketplace(), getSeller(invite.grokbotId)]);
  if (!app) throw new Error("A aplicação do Mercado Pago não está vinculada.");
  const token = await sellerGrant(app, {
    grant_type: "authorization_code", code,
    redirect_uri: paymentUrl(CALLBACK_PATH).href,
    code_verifier: decryptSecret(invite.verifierEnc),
  });
  const credentials = sellerCredentials(token, previous?.sellerId);
  if (credentials.sellerId === app.ownerId) throw new Error("Entre com a conta do vendedor.");

  await db.transaction(async (tx) => {
    const [used] = await tx.update(mercadoPagoInvites)
      .set({ usedAt: Date.now(), verifierEnc: null, stateHash: null, stateExpiresAt: null })
      .where(and(
        eq(mercadoPagoInvites.inviteHash, invite.inviteHash),
        eq(mercadoPagoInvites.verifierEnc, invite.verifierEnc!),
        gt(mercadoPagoInvites.expiresAt, Date.now()),
        isNull(mercadoPagoInvites.usedAt),
      )).returning({ id: mercadoPagoInvites.grokbotId });
    if (!used) throw new Error("O convite foi substituído. Solicite o link atual.");
    const [saved] = await tx.insert(mercadoPagoSellers)
      .values({ grokbotId: invite.grokbotId, ...credentials })
      .onConflictDoUpdate({
        target: mercadoPagoSellers.grokbotId,
        set: credentials,
        setWhere: eq(mercadoPagoSellers.sellerId, credentials.sellerId),
      }).returning({ id: mercadoPagoSellers.grokbotId });
    if (!saved) throw new Error("Esta configuração já está vinculada a outro vendedor.");
  });
}
