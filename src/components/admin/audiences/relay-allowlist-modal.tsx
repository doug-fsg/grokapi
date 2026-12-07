"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Entry = {
  id: string;
  conversation_id: string;
  contact_id: number | null;
  label: string | null;
  note: string | null;
};

type Props = {
  grokbotId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function RelayAllowlistModal({ grokbotId, open, onOpenChange }: Props) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [conversationId, setConversationId] = useState("");
  const [contactId, setContactId] = useState("");
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/grokbots/${grokbotId}/relay-allowlist`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha ao carregar");
      setEntries(j.entries ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha");
    } finally {
      setLoading(false);
    }
  }, [grokbotId]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  async function addEntry() {
    setSaving(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/grokbots/${grokbotId}/relay-allowlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversation_id: conversationId.trim(),
          contact_id: contactId.trim() ? Number(contactId) : null,
          label: label.trim() || null,
          note: note.trim() || null,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha");
      setEntries(j.entries ?? []);
      setConversationId("");
      setContactId("");
      setLabel("");
      setNote("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha");
    } finally {
      setSaving(false);
    }
  }

  async function removeEntry(entryId: string) {
    setSaving(true);
    setError("");
    try {
      const r = await fetch(
        `/api/admin/grokbots/${grokbotId}/relay-allowlist?entryId=${encodeURIComponent(entryId)}`,
        { method: "DELETE" },
      );
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha");
      setEntries(j.entries ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Contatos autorizados no webhook</DialogTitle>
          <DialogDescription>
            Fora dos públicos de marketing: com modo <strong>Só quem está na lista</strong>, estes
            contatos ainda recebem <code className="text-xs">message_created</code> no Grok. Ao
            adicionar por conversa, o <strong>contato ManyTalks</strong> é salvo — se o mesmo
            contato abrir <strong>outra conversa</strong>, o webhook continua chegando. Não entram
            no remarketing.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-lg border border-border p-3">
          <div className="space-y-2">
            <Label htmlFor="allow-conv">ID da conversa (display_id)</Label>
            <Input
              id="allow-conv"
              placeholder="ex. 48291"
              value={conversationId}
              onChange={(e) => setConversationId(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="allow-contact">ID contato (opcional; preenche sozinho)</Label>
              <Input
                id="allow-contact"
                placeholder="ManyTalks"
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="allow-label">Nome / rótulo</Label>
              <Input
                id="allow-label"
                placeholder="Rodrigo"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="allow-note">Nota</Label>
            <Input
              id="allow-note"
              placeholder="Avisar quando campanha X terminar"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <Button
            type="button"
            size="sm"
            disabled={saving || !conversationId.trim()}
            onClick={() => void addEntry()}
          >
            Adicionar
          </Button>
        </div>

        {error ? <p className="text-sm text-[var(--grokbott-danger)]">{error}</p> : null}

        <ul className="space-y-2">
          {loading ? (
            <p className="text-sm text-[var(--grokbott-text-secondary)]">Carregando…</p>
          ) : null}
          {!loading && !entries.length ? (
            <p className="text-sm text-[var(--grokbott-text-secondary)]">Nenhum contato extra.</p>
          ) : null}
          {entries.map((e) => (
            <li
              key={e.id}
              className="flex items-start justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {e.label || `conv ${e.conversation_id}`}
                  <span className="ml-2 font-normal text-[var(--grokbott-text-secondary)]">
                    #{e.conversation_id}
                    {e.contact_id != null ? ` · contato ${e.contact_id}` : ""}
                  </span>
                </p>
                {e.note ? (
                  <p className="text-xs text-[var(--grokbott-text-secondary)]">{e.note}</p>
                ) : null}
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={saving}
                onClick={() => void removeEntry(e.id)}
              >
                Remover
              </Button>
            </li>
          ))}
        </ul>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}