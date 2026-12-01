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
          <DialogTitle>Buscar de novo</DialogTitle>
          <DialogDescription>
            A busca pode trazer contatos diferentes dos que estão na lista hoje. Se confirmar,
            a lista será substituída pelo novo resultado.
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
            variant="success"
            disabled={busy}
            onClick={() => void onUpdateList()}
          >
            {busy ? "Buscando…" : "Atualizar lista"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}