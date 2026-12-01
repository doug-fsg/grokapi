"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy?: boolean;
  onUpdateList: () => void;
};

export function AudienceRescanDialog({ open, onOpenChange, busy, onUpdateList }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Buscar próximo lote</DialogTitle>
          <DialogDescription>
            Vamos buscar até o limite configurado, pulando conversas que já estão na lista. Se não
            houver conversas novas, você verá um aviso.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:justify-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Manter lista atual
          </Button>
          <Button
            type="button"
            size="sm"
            variant="default"
            disabled={busy}
            onClick={() => void onUpdateList()}
          >
            {busy ? "Buscando…" : "Buscar próximo lote"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}