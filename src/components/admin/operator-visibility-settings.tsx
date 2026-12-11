"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Row = {
  id: string;
  name: string;
  manytalksAccountId: number;
  hiddenFromOperators: boolean;
};

export function OperatorVisibilitySettings() {
  const [ready, setReady] = useState(false);
  const [isSuper, setIsSuper] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const me = await fetch("/api/admin/me").then((r) => r.json());
    if (me.role !== "super_admin") {
      setIsSuper(false);
      setReady(true);
      return;
    }
    setIsSuper(true);
    const visRes = await fetch("/api/admin/operator-visibility");
    const j = await visRes.json();
    if (!visRes.ok) {
      setError(j.error ?? "Falha ao carregar.");
      setReady(true);
      return;
    }
    const list: Row[] = j.grokbots ?? [];
    setRows(list);
    setHidden(new Set(list.filter((g) => g.hiddenFromOperators).map((g) => g.id)));
    setReady(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!ready) return null;
  if (!isSuper) return null;

  function toggle(id: string, checked: boolean) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const r = await fetch("/api/admin/operator-visibility", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hiddenGrokbotIds: [...hidden] }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Falha ao salvar.");
      setMessage("Visibilidade atualizada.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold">Visibilidade para operadores</h2>
        <p className="text-sm text-[var(--grokbott-text-secondary)]">
          Contas marcadas ficam ocultas na lista e no painel para quem entra com login de{" "}
          <span className="font-mono text-xs">ADMIN_*</span> (operador). Super admin vê todas.
        </p>
      </div>
      {!rows.length ? (
        <p className="text-sm text-[var(--grokbott-text-secondary)]">Nenhum bot cadastrado.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {rows.map((g) => (
            <li key={g.id} className="flex items-start gap-3 px-3 py-2.5 text-sm">
              <input
                id={`hide-${g.id}`}
                type="checkbox"
                className="mt-1 h-4 w-4 rounded border-border"
                checked={hidden.has(g.id)}
                onChange={(e) => toggle(g.id, e.target.checked)}
              />
              <label htmlFor={`hide-${g.id}`} className="min-w-0 cursor-pointer">
                <span className="font-medium">{g.name}</span>
                <span className="mt-0.5 block text-xs text-[var(--grokbott-text-secondary)]">
                  Account {g.manytalksAccountId} — ocultar de operadores
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" onClick={() => void save()} disabled={saving}>
          {saving ? "Salvando…" : "Salvar visibilidade"}
        </Button>
        {message ? (
          <p className="text-sm text-[var(--grokbott-success)]" role="status">
            {message}
          </p>
        ) : null}
        {error ? <p className="text-sm text-[var(--grokbott-danger)]">{error}</p> : null}
      </div>
    </Card>
  );
}