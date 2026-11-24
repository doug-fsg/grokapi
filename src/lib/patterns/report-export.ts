import type { PatternDraft } from "@/lib/patterns/analyze";
import { renderPlaybookClientPdf } from "@/lib/patterns/playbook-client-pdf";

export type PlaybookReportExport = {
  botName: string;
  scanId?: string;
  createdAt?: string;
  draft: PatternDraft;
  meta?: Record<string, string | number | null | undefined>;
};

function safeFilename(botName: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  const safeBot = botName.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_") || "bot";
  return `playbook_atendimento_${safeBot}_${stamp}.pdf`;
}

export async function downloadPlaybookReportPdf(exp: PlaybookReportExport): Promise<void> {
  const doc = await renderPlaybookClientPdf(exp);
  doc.save(safeFilename(exp.botName));
}