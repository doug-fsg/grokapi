"use client";

import { useEffect, useMemo, useState } from "react";
import {
  COHORT_SIZE_MAX,
  COHORT_SIZE_MIN,
  COHORT_SIZE_OPTIONS,
} from "@/lib/patterns/filters";

const selectCls =
  "h-9 w-full rounded-md border border-input bg-[var(--grokbott-surface-1)] px-2 text-sm";

type Props = {
  value: number;
  disabled?: boolean;
  onChange: (n: number) => void;
};

export function PlaybookCohortSizeField({ value, disabled, onChange }: Props) {
  const presetSet = useMemo(() => new Set<number>(COHORT_SIZE_OPTIONS), []);
  const [custom, setCustom] = useState(() => !presetSet.has(value));

  useEffect(() => {
    if (presetSet.has(value)) setCustom(false);
  }, [value, presetSet]);

  const selectValue = custom ? "custom" : String(value);

  function clamp(n: number) {
    return Math.max(COHORT_SIZE_MIN, Math.min(COHORT_SIZE_MAX, Math.floor(n) || COHORT_SIZE_MIN));
  }

  const volumeTip = `Até ${value * 2} conversas no total. Máximo ${COHORT_SIZE_MAX} por lado.`;

  return (
    <div className="space-y-2">
      <select
        id="pb-cohort"
        className={selectCls}
        disabled={disabled}
        title={volumeTip}
        value={selectValue}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "custom") {
            setCustom(true);
            return;
          }
          setCustom(false);
          onChange(clamp(Number(v)));
        }}
      >
        {COHORT_SIZE_OPTIONS.map((n) => (
          <option key={n} value={n}>
            {n} fechou + {n} não ({n * 2} total)
          </option>
        ))}
        <option value="custom">Outro número</option>
      </select>

      {custom ? (
        <input
          type="number"
          aria-label="Número de conversas por lado"
          title={volumeTip}
          min={COHORT_SIZE_MIN}
          max={COHORT_SIZE_MAX}
          className={selectCls}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(clamp(Number(e.target.value)))}
        />
      ) : null}
    </div>
  );
}