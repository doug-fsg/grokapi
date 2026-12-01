import { decryptSecret } from "@/lib/crypto";
import { createAsaasCheckout } from "./asaas-checkout";
import { parseMinorUnits, type PublishedPayments } from "./catalog";
import { mercadoPago, paymentUrl, providerId } from "./mercado-pago";
import { sellerAccess } from "./sellers";
import { getPaymentSettings } from "./settings";

export const CHECKOUT_MINUTES = 60;

type Preference = {
  id?: string;
  init_point?: string;
  client_id?: string | number;
  collector_id?: number | string;
  marketplace_fee?: number | string;
  external_reference?: string;
  items?: { id?: string; quantity?: number; currency_id?: string; unit_price?: number | string }[];
};

export async function createProviderCheckout(input: {
  grokbotId: string;
  payments: PublishedPayments;
  offer: PublishedPayments["offers"][number];
  reference: string;
  expiresAt: number;
}) {
  const { payments, offer, reference, expiresAt, grokbotId } = input;
  const settlement = payments.settlement;
  if (payments.provider === "asaas" && settlement && "environment" in settlement) {
    const settings = await getPaymentSettings(grokbotId);
    if (!settings?.asaasKeyEnc || settings.asaasSellerId !== settlement.seller_id) {
      throw new Error("As credenciais do Asaas precisam corresponder à conta publicada.");
    }
    return createAsaasCheckout({
      environment: settlement.environment, key: decryptSecret(settings.asaasKeyEnc),
      walletId: settlement.wallet_id, offer, reference, minutes: CHECKOUT_MINUTES,
    });
  }
  if (payments.provider !== "mercado_pago" || !settlement || !("app_id" in settlement)) {
    throw new Error("Conta de pagamentos indisponível.");
  }
  const seller = await sellerAccess(grokbotId, settlement);
  const notify = paymentUrl("/api/hooks/mercado-pago/payment");
  notify.searchParams.set("bot", grokbotId);
  const returnUrl = paymentUrl("/payments/return").href;
  const fee = offer.commission_cents;
  if (!fee || fee >= offer.amount_cents) throw new Error("Comissão inválida na oferta publicada.");
  const result = await mercadoPago<Preference>("/checkout/preferences", {
    token: seller.token,
    body: {
      items: [{
        id: offer.id, title: offer.name, description: offer.description || offer.name,
        currency_id: "BRL", quantity: 1, unit_price: offer.amount_cents / 100,
      }],
      marketplace_fee: fee / 100,
      external_reference: reference,
      notification_url: notify.href,
      back_urls: { success: returnUrl, pending: returnUrl, failure: returnUrl },
      expires: true,
      expiration_date_from: new Date(expiresAt - CHECKOUT_MINUTES * 60_000).toISOString(),
      expiration_date_to: new Date(expiresAt).toISOString(),
      payment_methods: { installments: 1 },
    },
  });
  const item = result.items?.[0];
  if (!result.id || !result.init_point || result.external_reference !== reference ||
      providerId(result.collector_id) !== settlement.seller_id ||
      providerId(result.client_id) !== settlement.app_id ||
      parseMinorUnits(String(result.marketplace_fee)) !== fee ||
      result.items?.length !== 1 || item?.id !== offer.id || item.quantity !== 1 ||
      item.currency_id !== "BRL" || parseMinorUnits(String(item.unit_price)) !== offer.amount_cents) {
    throw new Error("O Mercado Pago retornou dados diferentes da oferta ou do split publicado.");
  }
  const url = new URL(result.init_point);
  if (url.protocol !== "https:" || url.username || url.password ||
      !["www.mercadopago.com.br", "mercadopago.com.br", "www.mercadopago.com", "mercadopago.com"].includes(url.hostname)) {
    throw new Error("O Mercado Pago retornou um endereço de checkout inválido.");
  }
  return { providerId: result.id, url: url.href };
}
