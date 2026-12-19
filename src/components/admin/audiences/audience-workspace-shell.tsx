"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AudienceCampaignProvider, useAudienceCampaign } from "./audience-campaign-context";
import {
  AudienceActionBarDock,
  AudienceActionBarProvider,
} from "./audience-action-bar";
import { AudienceSectionSidebar } from "./audience-section-sidebar";
import { cn } from "@/lib/utils";
import { AudienceScanStatus } from "./audience-scan-status";
import { AudienceScanControls } from "./audience-scan-controls";

const MOBILE_SECTIONS = [
  { slug: "filtros", label: "Montar busca" },
  { slug: "contatos", label: "Contatos" },
  { slug: "ativar", label: "Ligar ao Grok" },
] as const;

function WorkspaceChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { grokbotId, botName, campaign, listReady, scanning, scanPaused, error, msg } =
    useAudienceCampaign();

  const campaignId = campaign?.id ?? "";
  const base = `/grokbots/${grokbotId}/publicos/${campaignId}`;
  const audienceName = campaign?.name ?? "Público";

  return (
    <div className="fixed inset-x-0 bottom-0 top-14 z-10 flex overflow-hidden bg-background md:left-60">
      <AudienceSectionSidebar
        base={base}
        pathname={pathname}
        listReady={listReady}
        scanning={scanning || scanPaused}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="z-20 shrink-0 space-y-2 border-b border-border bg-[var(--grokbott-surface-1)] px-4 py-4 md:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="truncate text-lg font-semibold text-[var(--grokbott-text-primary)]">
                {audienceName}
              </h1>
              <p className="text-sm text-[var(--grokbott-text-secondary)]">Bot {botName}</p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/grokbots/${grokbotId}/publicos`}>Ver todos</Link>
            </Button>
          </div>

          {(error || msg || campaign?.scan_error || scanning || scanPaused) && (
            <div className="space-y-2 text-sm">
              {error ? <p className="text-[var(--grokbott-danger)]">{error}</p> : null}
              {msg && !scanning ? (
                <p className="text-[var(--grokbott-text-secondary)]">{msg}</p>
              ) : null}
              {campaign?.scan_error ? (
                <p className="text-[var(--grokbott-danger)]">{campaign.scan_error}</p>
              ) : null}
              <AudienceScanStatus
                scanning={scanning}
                paused={scanPaused}
                scanProgressRaw={campaign?.scan_progress}
              />
              <AudienceScanControls />
              {scanning || scanPaused ? (
                <p className="text-xs text-[var(--grokbott-text-secondary)]">
                  A busca roda em segundo plano. Pode fechar esta página; o worker continua.
                </p>
              ) : null}
            </div>
          )}

          <nav className="flex gap-2 overflow-x-auto pb-0.5 md:hidden" aria-label="Etapas">
            {MOBILE_SECTIONS.map(({ slug, label }) => {
              const href = `${base}/${slug}`;
              const current = pathname.endsWith(`/${slug}`);
              const locked =
                (slug === "contatos" && !listReady && !scanning && !scanPaused) ||
                (slug === "ativar" && !listReady);
              if (locked) {
                return (
                  <span
                    key={slug}
                    className="shrink-0 rounded-md px-3 py-2 text-xs text-[var(--grokbott-text-secondary)] opacity-50"
                  >
                    {label}
                  </span>
                );
              }
              return (
                <Link
                  key={slug}
                  href={href}
                  className={cn(
                    "shrink-0 rounded-md px-3 py-2 text-xs",
                    current
                      ? "bg-[rgb(var(--solid-2))] font-medium shadow-[inset_0_-2px_0_rgb(var(--teal-9))]"
                      : "text-[var(--grokbott-text-secondary)]",
                  )}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">{children}</div>
          <AudienceActionBarDock />
        </div>
      </div>
    </div>
  );
}

export function AudienceWorkspaceShell({
  grokbotId,
  campaignId,
  children,
}: {
  grokbotId: string;
  campaignId: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="min-h-[calc(100vh-3.5rem)]" aria-hidden />
      <AudienceCampaignProvider grokbotId={grokbotId} campaignId={campaignId}>
        <AudienceActionBarProvider>
          <WorkspaceChrome>{children}</WorkspaceChrome>
        </AudienceActionBarProvider>
      </AudienceCampaignProvider>
    </>
  );
}