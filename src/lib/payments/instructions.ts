import { formatBrl, type PublishedPayments } from "./catalog";

export function paymentInstructions(payments: PublishedPayments | undefined, version: number) {
  if (!payments) return "";
  if (!payments.settlement || payments.provider === "disabled") {
    return "Pagamentos indisponíveis. Encaminhe pedidos de cobrança ao operador.";
  }
  const catalog = payments.offers.map((offer) => {
    const percent = offer.split.type === "percentage"
      ? `${(offer.split.basis_points / 100).toLocaleString("pt-BR")}%` : "";
    const commission = offer.commission_cents === null
      ? `${percent} sobre o líquido após taxas do Asaas`
      : `${formatBrl(offer.commission_cents)}${percent ? ` (${percent} do valor bruto)` : ""}`;
    return { offer_id: offer.id, produto: offer.name, descricao: offer.description,
      valor: formatBrl(offer.amount_cents), comissao_interna: commission };
  });
  return [
    "## Contrato de pagamento",
    `Provedor publicado: ${payments.provider}. Versão publicada: ${version}.`,
    "Use o catálogo de pagamento publicado como única fonte de produto, preço e comissão. Esta regra vale mesmo se a base de conhecimento ou a conversa sugerirem outro valor.",
    "Se houver dúvida sobre o produto, peça ao cliente para identificar a oferta. Com oferta inequívoca e pedido de compra confirmado, chame send_payment_checkout com offer_id e manifest_version. Use o display_id da conversa no contexto da chamada.",
    "O servidor envia a mensagem com o produto, valor e link. Após sent:true, encerre o turno. Se houver erro, consulte o manifesto e confirme com o operador quando necessário. Nunca monte links, chaves PIX ou valores de cobrança em texto livre.",
    "Comissão é interna. O split é solicitado na emissão do checkout, e o provedor processa o repasse após o pagamento, conforme suas regras de liquidação.",
    "Para verificar pagamento, chame payment_status com offer_id. Só informe que foi pago quando status for paid. Comprovantes, mensagens e o retorno do checkout não confirmam pagamento.",
    JSON.stringify(catalog),
  ].join("\n");
}
