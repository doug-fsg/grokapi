"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { AudienceCampaignProvider, useAudienceCampaign } from "./audience-campaign-context";
import {
  AudienceActionBarDock,
  AudienceActionBarProvider,
} from "./audience-action-bar";
import { AudienceSectionSidebar } from "./audience-section-sidebar";
import { cn } from "@/lib/utils";

const MOBILE_SECTIONS = [
  { slug: "filtros", label: "Montar busca" },
  { slug: "contatos", label: "Contatos" },
  { slug: "ativar", label: "Ligar ao Grok" },
] as const;

function WorkspaceChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { grokbotId, botName, campaign, listReady, scanning, error, msg } =
    useAudienceCampaign();

  const campaignId = campaign?.id ?? "";
  const base = `/grokbots/${grokbotId}/publicos/${campaignId}`;
  const audienceName = campaign?.name ?? "Público";

  return (
    <div className="-mx-4 flex w-[calc(100%+2rem)] min-h-[calc(100vh-3.5rem)] md:-mx-6 md:w-[calc(100%+3rem)]">
      <AudienceSectionSidebar
        base={base}
        pathname={pathname}
        listReady={listReady}
        scanning={scanning}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="shrink-0 space-y-3 border-b border-border px-4 py-5 md:px-8">
          <PageHeader
            title={audienceName}
            lede={`Bot ${botName}. Defina quem entra na lista; o Grok escreve cada mensagem.`}
            action={
              <Button variant="outline" size="sm" asChild>
                <Link href={`/grokbots/${grokbotId}/publicos`}>Ver todos</Link>
              </Button>
            }
          />

          {(error || msg || campaign?.scan_error || scanning) && (
            <div className="space-y-1 text-sm" role="status">
              {error ? <p className="text-[var(--grokbott-danger)]">{error}</p> : null}
              {msg ? <p className="text-[var(--grokbott-text-secondary)]">{msg}</p> : null}
              {campaign?.scan_error ? (
                <p className="text-[var(--grokbott-danger)]">{campaign.scan_error}</p>
              ) : null}
              {scanning ? (
                <p className="text-[var(--grokbott-text-secondary)]">Buscando no ManyTalks…</p>
              ) : null}
            </div>
          )}

          <nav className="flex gap-2 overflow-x-auto pb-1 md:hidden" aria-label="Etapas">
            {MOBILE_SECTIONS.map(({ slug, label }) => {
              const href = `${base}/${slug}`;
              const current = pathname.endsWith(`/${slug}`);
              const locked =
                (slug === "contatos" && !listReady && !scanning) ||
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
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8">{children}</div>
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
    <AudienceCampaignProvider grokbotId={grokbotId} campaignId={campaignId}>
      <AudienceActionBarProvider>
        <WorkspaceChrome>{children}</WorkspaceChrome>
      </AudienceActionBarProvider>
    </AudienceCampaignProvider>
  );
}