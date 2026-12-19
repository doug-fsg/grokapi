"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import { useAudienceCampaign } from "./audience-campaign-context";

export function AudienceScanControls() {
  const { scanning, scanPaused, working, post } = useAudienceCampaign();
  const [cancelOpen, setCancelOpen] = useState(false);

  if (!scanning && !scanPaused) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {scanning ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={working !== null}
          onClick={() => void post("pause_scan")}
        >
          {working === "pause_scan" ? "Pausando…" : "Pausar busca"}
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          disabled={working !== null}
          onClick={() => void post("resume_scan")}
        >
          {working === "resume_scan" ? "Continuando…" : "Continuar busca"}
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={working !== null}
        onClick={() => setCancelOpen(true)}
      >
        Cancelar busca
      </Button>
      <ConfirmModal
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancelar esta busca?"
        description="A lista atual de contatos permanece como estava. O que já foi analisado nesta busca é descartado."
        confirmLabel="Cancelar busca"
        danger
        busy={working === "cancel_scan"}
        onConfirm={async () => {
          const ok = await post("cancel_scan");
          if (ok) setCancelOpen(false);
        }}
      />
    </div>
  );
}
