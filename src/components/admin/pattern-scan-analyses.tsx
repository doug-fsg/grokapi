"use client";

import { useEffect, useRef, useState } from "react";
import { LabelTip } from "@/components/admin/label-tip";
import {
  ANALYSIS_KIND_OPTIONS,
  type PlaybookAnalysis,
  type PlaybookAnalysisIntent,
  type PlaybookAnalysisKind,
} from "@/lib/patterns/filters";

type Props = {
  value: PlaybookAnalysis[];
  disabled?: boolean;
  onChange: (next: PlaybookAnalysis[]) => void;
};

export function PatternScanAnalyses({ value, disabled, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = new Set(value.map((a) => a.kind));
  const summary =
    value.length === 0
      ? "Escolha o foco"
      : value
          .map((a) => {
            const meta = ANALYSIS_KIND_OPTIONS.find((o) => o.kind === a.kind);
            const mode = a.intent === "audit" ? "auditoria" : "aprender";
            return `${meta?.label ?? a.kind}, ${mode}`;
          })
          .join(", ");

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function toggle(kind: PlaybookAnalysisKind) {
    if (disabled) return;
    if (selected.has(kind)) {
      onChange(value.filter((a) => a.kind !== kind));
      return;
    }
    onChange([...value, { kind, intent: "learn" }]);
  }

  function setIntent(kind: PlaybookAnalysisKind, intent: PlaybookAnalysisIntent) {
    if (disabled) return;
    onChange(value.map((a) => (a.kind === kind ? { ...a, intent } : a)));
  }

  return (
    <LabelTip
      label="Foco da análise"
      tip="Marque um ou dois temas. Fechou vs não exige amostra por lado."
    >
      <div ref={rootRef} className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          className="h-9 w-full rounded-md border border-input bg-[var(--grokbott-surface-1)] px-2 text-left text-sm disabled:opacity-50"
        >
          <span className="line-clamp-1">{summary}</span>
        </button>
        {open ? (
          <div className="absolute z-20 mt-1 w-full space-y-2 rounded-md border border-[var(--grokbott-hairline)] bg-[var(--grokbott-surface-2)] p-2 shadow-md">
            {ANALYSIS_KIND_OPTIONS.map((opt) => {
              const current = value.find((a) => a.kind === opt.kind);
              const on = Boolean(current);
              return (
                <div
                  key={opt.kind}
                  className="space-y-1 rounded-md border border-[var(--grokbott-hairline)] p-2"
                >
                  <label className="flex items-start gap-2 text-sm" title={opt.hint}>
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={on}
                      disabled={disabled}
                      onChange={() => toggle(opt.kind)}
                    />
                    <span>{opt.label}</span>
                  </label>
                  {on ? (
                    <select
                      className="h-8 w-full rounded-md border border-input bg-[var(--grokbott-surface-1)] px-2 text-xs"
                      value={current?.intent ?? "learn"}
                      disabled={disabled}
                      onChange={(e) =>
                        setIntent(opt.kind, e.target.value as PlaybookAnalysisIntent)
                      }
                    >
                      {opt.kind === "language" ? (
                        <>
                          <option value="learn">Copiar boa comunicação</option>
                          <option value="audit">Achar erros de fala</option>
                        </>
                      ) : (
                        <>
                          <option value="learn">Comparar quem fecha</option>
                          <option value="audit">Achar falhas de abordagem</option>
                        </>
                      )}
                    </select>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </LabelTip>
  );
}