"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBrl, grossCommission, parseMinorUnits, type PaymentOffer, type PaymentProvider } from "@/lib/payments/catalog";

export type OfferFields = {
  id: string;
  name: string;
  description: string;
  amount: string;
  splitType: PaymentOffer["split"]["type"];
  splitValue: string;
};

const editableDecimal = (value: number) => (value / 100).toFixed(2).replace(".", ",");

export function offerFields(offer: PaymentOffer): OfferFields {
  return {
    id: offer.id, name: offer.name, description: offer.description,
    amount: editableDecimal(offer.amount_cents), splitType: offer.split.type,
    splitValue: editableDecimal(offer.split.type === "fixed" ? offer.split.cents : offer.split.basis_points),
  };
}

export function toOffer(fields: OfferFields): PaymentOffer | null {
  const amount = parseMinorUnits(fields.amount);
  const split = parseMinorUnits(fields.splitValue);
  if (!amount || !split || !fields.name.trim()) return null;
  return {
    id: fields.id, name: fields.name.trim(), description: fields.description.trim(),
    amount_cents: amount,
    split: fields.splitType === "fixed" ? { type: "fixed", cents: split } : { type: "percentage", basis_points: split },
  };
}

export function PaymentOfferFields({ fields, index, provider, onChange, onRemove }: {
  fields: OfferFields;
  index: number;
  provider: PaymentProvider;
  onChange: (fields: OfferFields) => void;
  onRemove: () => void;
}) {
  const id = `offer-${fields.id}`;
  const offer = toOffer(fields);
  const commission = offer && (provider !== "asaas" || offer.split.type === "fixed")
    ? formatBrl(grossCommission(offer)) : null;
  return (
    <fieldset className="space-y-3 border-t border-border pt-3">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={`${id}-name`}>{`Produto ${index + 1}`}</Label>
        <Button type="button" size="sm" variant="ghost" onClick={onRemove} aria-label={`Remover ${fields.name || `produto ${index + 1}`} do rascunho`}>
          <Trash2 aria-hidden="true" className="size-4" />
        </Button>
      </div>
      <Input id={`${id}-name`} value={fields.name} maxLength={100} required
        onChange={(event) => onChange({ ...fields, name: event.target.value })} />
      <div className="space-y-1">
        <Label htmlFor={`${id}-description`}>Descrição opcional</Label>
        <Input id={`${id}-description`} value={fields.description} maxLength={250}
          onChange={(event) => onChange({ ...fields, description: event.target.value })} />
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor={`${id}-price`}>Preço em R$</Label>
          <Input id={`${id}-price`} inputMode="decimal" placeholder="0,00" value={fields.amount} required
            onChange={(event) => onChange({ ...fields, amount: event.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-type`}>Tipo de comissão</Label>
          <select id={`${id}-type`} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            value={fields.splitType} onChange={(event) => onChange({ ...fields, splitType: event.target.value === "fixed" ? "fixed" : "percentage", splitValue: "" })}>
            <option value="percentage">Percentual</option>
            <option value="fixed">Valor fixo</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-split`}>{fields.splitType === "fixed" ? "Comissão em R$" : "Comissão em %"}</Label>
          <Input id={`${id}-split`} inputMode="decimal" placeholder="0,00" value={fields.splitValue} required
            onChange={(event) => onChange({ ...fields, splitValue: event.target.value })} />
        </div>
      </div>
      {commission && <p className="text-xs tabular-nums text-[var(--grokbott-text-secondary)]">Comissão por venda: {commission}</p>}
    </fieldset>
  );
}
