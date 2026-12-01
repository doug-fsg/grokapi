import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdirSync, mkdtempSync, rmdirSync, rmSync } from "node:fs";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { createGrokbot, replaceInboxes } from "@/lib/admin/grokbot-service";
import { getDb } from "@/lib/db";
import { mercadoPagoSellers, paymentCheckouts } from "@/lib/db/payments-schema";
import { grokbots, jobs, paymentEvents } from "@/lib/db/schema";
import { toolsFromPolicy } from "@/lib/grok/tools";
import { publishManifest } from "@/lib/manifest/publish";
import { catalogSchema, emptyCatalog, grossCommission, type PaymentOffer } from "@/lib/payments/catalog";
import { beginAuthorization, finishAuthorization, invitationDetails, issueInvitation } from "@/lib/payments/invitations";
import { connectMarketplace } from "@/lib/payments/marketplace";
import { reconcileAsaas, reconcileMercadoPago } from "@/lib/payments/reconcile";
import { sellerAccess } from "@/lib/payments/sellers";
import { savePaymentSettings } from "@/lib/payments/settings";
import { verifyMercadoPagoWebhook } from "@/lib/payments/webhook-auth";
import { executeTool } from "./tool-exec";

const product: PaymentOffer = {
  id: "31a6e9b5-1f27-4b61-84c2-72704a3825ff", name: "Consultoria",
  description: "Sessão individual", amount_cents: 9999,
  split: { type: "percentage", basis_points: 1250 },
};

test("catálogo rejeita comissões inválidas e calcula split em centavos", () => {
  assert.equal(grossCommission(product), 1250);
  assert.equal(grossCommission({ ...product, amount_cents: 15, split: { type: "percentage", basis_points: 1000 } }), 2);
  assert.equal(catalogSchema.safeParse({
    ...emptyCatalog, provider: "mercado_pago", offers: [{ ...product, split: { type: "fixed", cents: 9999 } }],
  }).success, false);
  assert.equal(catalogSchema.safeParse({
    ...emptyCatalog, provider: "mercado_pago", offers: [product, product],
  }).success, false);
});

test("assinatura do Mercado Pago vincula ID e requisição", () => {
  const secret = "webhook-test-secret";
  const ts = "1742505638683";
  const digest = createHmac("sha256", secret).update(`id:123;request-id:req;ts:${ts};`).digest("hex");
  const header = `ts=${ts},v1=${digest}`;
  assert.equal(verifyMercadoPagoWebhook(secret, "123", "req", header), true);
  assert.equal(verifyMercadoPagoWebhook(secret, "124", "req", header), false);
  assert.equal(verifyMercadoPagoWebhook(secret, "123", "outro", header), false);
});

test("OAuth, publicação, envio e conciliação preservam o contrato de pagamento", async (t) => {
  mkdirSync(".tmp", { recursive: true });
  const directory = mkdtempSync(".tmp/payments-test-");
  const filename = `${directory}/test.sqlite`;
  t.after(() => {
    getDb().$client.close();
    try {
      for (const suffix of ["-wal", "-shm", ""]) rmSync(filename + suffix, { force: true });
      rmdirSync(directory);
    } catch (err) {
      // No Windows, handles de transações libSQL podem ficar abertos até o fim do processo.
      const code = (err as NodeJS.ErrnoException).code;
      if (process.platform !== "win32" || !["EPERM", "EBUSY"].includes(code ?? "")) throw err;
    }
  });
  process.env.DATABASE_URL = `file:./${filename}`;
  process.env.NEXT_PUBLIC_APP_URL = "https://grok.test";
  process.env.MASTER_ENCRYPTION_KEY = "test-only-encryption-key";
  process.env.MANYTALKS_BASE = "https://manytalks.test";
  process.env.MANYTALKS_SERVICE_TOKEN = "test-only-manytalks";
  execFileSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"]);

  const sent: string[] = [];
  let preference: Record<string, unknown> = {};
  let asaasCheckout: Record<string, unknown> = {};
  let paymentStatus = "approved";
  let returnedOrder = "preference-123";
  let providerAmount = 99.99;
  let fee = 12.5;
  let sellerId = 345678;
  let refreshes = 0;
  const fetchMock = t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    if (url.hostname === "manytalks.test") {
      if (init?.method === "POST" && url.pathname.endsWith("/messages")) {
        sent.push(String(body.content));
        return Response.json({ id: 91 });
      }
      return Response.json({ inbox_id: url.pathname.endsWith("/99") ? 99 : 2, meta: { sender: { id: 42 } } });
    }
    if (url.pathname === "/oauth/token") {
      if (body.grant_type === "client_credentials") return Response.json({ access_token: "mp-owner", user_id: 123456 });
      if (body.grant_type === "refresh_token") {
        assert.equal(body.refresh_token, "mp-seller-refresh");
        refreshes++;
      } else assert.equal(typeof body.code_verifier, "string");
      return Response.json({
        access_token: refreshes ? "mp-rotated" : "mp-seller", refresh_token: "mp-seller-refresh",
        user_id: sellerId, live_mode: true, expires_in: 7200,
      });
    }
    if (url.pathname === "/checkout/preferences") {
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer mp-seller");
      preference = body;
      return Response.json({
        ...body, marketplace_fee: fee, id: "preference-123", client_id: "12345", collector_id: 345678,
        init_point: "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=preference-123",
      });
    }
    if (url.pathname === "/v1/payments/789") return Response.json({
      id: 789, collector_id: 345678, currency_id: "BRL", live_mode: true,
      transaction_amount: providerAmount, status: paymentStatus,
      external_reference: preference.external_reference, order: { id: "1001" },
    });
    if (url.pathname === "/merchant_orders/1001") return Response.json({ preference_id: returnedOrder });
    if (url.pathname === "/v3/wallets/") return Response.json({ data: [{ id: "issuing-wallet" }] });
    if (url.pathname === "/v3/checkouts") {
      asaasCheckout = body;
      return Response.json({ id: "checkout-asaas" });
    }
    throw new Error(`Requisição inesperada no teste: ${url.pathname}`);
  });

  const { id: botId } = await createGrokbot({ name: "Vendas", manytalksAccountId: 10 });
  const db = getDb();
  await db.update(grokbots).set({ enabled: true }).where(eq(grokbots.id, botId));
  await replaceInboxes(botId, [{ inboxId: 2 }]);
  const draft = { ...emptyCatalog, provider: "mercado_pago" as const, offers: [product] };
  await savePaymentSettings(botId, draft, {});
  await assert.rejects(publishManifest(botId), /Vincule/);
  assert.equal((await db.select().from(grokbots).where(eq(grokbots.id, botId)).get())?.manifestVersion, 0);

  await connectMarketplace({ clientId: "12345", clientSecret: "mp-owner-secret", webhookSecret: "mp-webhook-secret" });
  const invite = await issueInvitation(botId);
  const token = new URL(invite.url).pathname.split("/").at(-1)!;
  assert.equal((await invitationDetails(token))?.name, "Vendas");
  const authorization = await beginAuthorization(token);
  assert.equal(authorization.url.searchParams.get("code_challenge_method"), "S256");
  await finishAuthorization(authorization.state, "provider-code");
  assert.equal(await invitationDetails(token), null);
  await assert.rejects(finishAuthorization(authorization.state, "provider-code"), /vencida/);
  const reconnect = await issueInvitation(botId);
  const other = await beginAuthorization(new URL(reconnect.url).pathname.split("/").at(-1)!);
  sellerId = 765432;
  await assert.rejects(finishAuthorization(other.state, "different-seller"), /credenciais/);
  sellerId = 345678;

  const manifest = await publishManifest(botId);
  assert.equal(manifest.manifest_version, 1);
  assert.match(manifest.prompt.system_compiled, /12,50/);
  assert.equal(manifest.payments?.offers[0].commission_cents, 1250);
  assert.equal(JSON.stringify(manifest).includes("mp-seller"), false);
  assert.equal(JSON.stringify(toolsFromPolicy(manifest)).includes("send_payment_checkout"), true);
  const args = { offer_id: product.id, manifest_version: 1 };
  const ctx = { conversationId: "27" };
  await assert.rejects(executeTool(manifest, ctx, "send_payment_checkout", { ...args, value: 0.01 }), /somente/);
  await assert.rejects(executeTool(manifest, ctx, "send_payment_checkout", { ...args, manifest_version: 2 }), /alterada/);
  await assert.rejects(executeTool(manifest, { conversationId: "99" }, "send_payment_checkout", args), /inboxes/);
  await assert.rejects(executeTool(manifest, ctx, "create_payment_link", { value: 1 }), /catálogo/);
  fee = 0;
  await assert.rejects(executeTool(manifest, ctx, "send_payment_checkout", args), /split publicado/);
  assert.equal(sent.length, 0);
  fee = 12.5;
  await savePaymentSettings(botId, { ...draft, offers: [{ ...product, amount_cents: 19999 }] }, {});
  await executeTool(manifest, ctx, "send_payment_checkout", args);
  await executeTool(manifest, ctx, "send_payment_checkout", args);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /Consultoria.*99,99/);
  assert.equal(preference.marketplace_fee, 12.5);
  assert.equal((preference.items as { unit_price: number }[])[0].unit_price, 99.99);
  assert.equal(fetchMock.mock.calls.filter((entry) => String(entry.arguments[0]).endsWith("/checkout/preferences")).length, 2);

  providerAmount = 1;
  await reconcileMercadoPago({ paymentId: "789", grokbotId: botId });
  providerAmount = 99.99;
  returnedOrder = "different-preference";
  await reconcileMercadoPago({ paymentId: "789", grokbotId: botId });
  assert.equal((await db.select().from(paymentEvents)).length, 0);
  returnedOrder = "preference-123";
  await reconcileMercadoPago({ paymentId: "789", grokbotId: botId });
  await reconcileMercadoPago({ paymentId: "789", grokbotId: botId });
  assert.equal((await db.select().from(paymentEvents)).length, 1);
  assert.equal((await db.select().from(jobs).where(eq(jobs.type, "process_checkout_paid_actions"))).length, 1);
  assert.equal((await db.select().from(paymentCheckouts).where(eq(paymentCheckouts.processorPaymentId, "789")).get())?.status, "paid");
  paymentStatus = "refunded";
  await reconcileMercadoPago({ paymentId: "789", grokbotId: botId });
  assert.equal((await db.select().from(paymentEvents).get())?.status, "REFUNDED");
  await db.update(mercadoPagoSellers).set({ expiresAt: 0 }).where(eq(mercadoPagoSellers.grokbotId, botId));
  assert.equal((await sellerAccess(botId)).token, "mp-rotated");
  assert.equal((await sellerAccess(botId)).token, "mp-rotated");
  assert.equal(refreshes, 1);

  await savePaymentSettings(botId, {
    ...draft, provider: "asaas", asaas_wallet_id: "recipient-wallet",
  }, { asaasApiKey: "asaas-key", asaasWebhookSecret: "asaas-webhook-token-with-32-chars" });
  const asaas = await publishManifest(botId);
  await assert.rejects(executeTool(manifest, ctx, "send_payment_checkout", args), /alterada/);
  await executeTool(asaas, { conversationId: "28" }, "send_payment_checkout", { ...args, manifest_version: 2 });
  assert.deepEqual(asaasCheckout.splits, [{ walletId: "recipient-wallet", percentualValue: 12.5 }]);
  assert.equal(sent.length, 2);
  await reconcileAsaas({ grokbotId: botId, checkoutId: "checkout-asaas", status: "PAID" });
  assert.equal((await db.select().from(paymentEvents)).length, 2);
});
