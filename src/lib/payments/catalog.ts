import { z } from "zod";

const positiveMinorUnits = z.number().int().min(1).max(99_999_999);

const offerSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100).regex(/^[^\r\n]+$/),
  description: z.string().trim().max(250),
  amount_cents: positiveMinorUnits,
  split: z.discriminatedUnion("type", [
    z.object({ type: z.literal("fixed"), cents: positiveMinorUnits }),
    z.object({ type: z.literal("percentage"), basis_points: z.number().int().min(1).max(9999) }),
  ]),
});

export type PaymentOffer = z.infer<typeof offerSchema>;
export type PaymentProvider = "mercado_pago" | "asaas";

export function grossCommission(offer: PaymentOffer) {
  return offer.split.type === "fixed"
    ? offer.split.cents
    : Math.floor((offer.amount_cents * offer.split.basis_points + 5_000) / 10_000);
}

export const catalogSchema = z.object({
  provider: z.enum(["disabled", "mercado_pago", "asaas"]),
  offers: z.array(offerSchema).max(30),
  asaas_environment: z.enum(["sandbox", "production"]),
  asaas_wallet_id: z.string().trim().max(100),
}).superRefine((catalog, ctx) => {
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const [index, offer] of catalog.offers.entries()) {
    const name = offer.name.toLocaleLowerCase("pt-BR");
    const issue = (field: string, message: string) =>
      ctx.addIssue({ code: "custom", path: ["offers", index, field], message });
    if (ids.has(offer.id) || names.has(name)) issue("name", "Use nomes de produto exclusivos.");
    ids.add(offer.id);
    names.add(name);
    if (offer.split.type === "fixed" || catalog.provider === "mercado_pago") {
      const commission = grossCommission(offer);
      if (commission <= 0 || commission >= offer.amount_cents) {
        issue("split", "O split deve render pelo menos R$ 0,01 e ser menor que o valor da oferta.");
      }
    }
  }
});

export type PaymentCatalogDraft = z.infer<typeof catalogSchema>;
export type PublishedPayments = {
  provider: PaymentProvider | "disabled";
  offers: (PaymentOffer & { commission_cents: number | null })[];
  commission_base?: "gross" | "net";
  settlement?: { seller_id: string; app_id: string } | { environment: "sandbox" | "production"; wallet_id: string; seller_id: string };
};

export const emptyCatalog: PaymentCatalogDraft = {
  provider: "disabled",
  offers: [],
  asaas_environment: "sandbox",
  asaas_wallet_id: "",
};

export function formatBrl(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export function parseMinorUnits(value: string) {
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
