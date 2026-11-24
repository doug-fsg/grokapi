import { BRAND } from "@/lib/brand";
import type { PatternDraft } from "@/lib/patterns/analyze";
import type { PlaybookReportExport } from "@/lib/patterns/report-export";

const C = {
  brand: [37, 99, 235] as const,
  brandDark: [30, 64, 175] as const,
  ink: [15, 23, 42] as const,
  muted: [100, 116, 139] as const,
  faint: [148, 163, 184] as const,
  card: [248, 250, 252] as const,
  cardBorder: [226, 232, 240] as const,
  success: [5, 150, 105] as const,
  warn: [217, 119, 6] as const,
  bullet: [249, 115, 22] as const,
  white: [255, 255, 255] as const,
};

type Ctx = {
  doc: import("jspdf").jsPDF;
  margin: number;
  contentW: number;
  pageH: number;
  pageW: number;
  y: number;
  page: number;
};

async function loadLogoDataUrl(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const r = await fetch("/brand/logo.png");
    if (!r.ok) return null;
    const blob = await r.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function formatDateBr(createdAt?: string): string {
  const d = createdAt ? new Date(createdAt) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toLocaleDateString("pt-BR", { dateStyle: "long" });
  return d.toLocaleDateString("pt-BR", { dateStyle: "long" });
}

function clientSubtitle(meta?: PlaybookReportExport["meta"]): string | null {
  if (!meta) return null;
  const conv = meta.Conversas;
  const msgs = meta.Mensagens;
  if (conv != null && msgs != null) {
    return `Levantamento com base em ${conv} conversas e ${msgs} mensagens entre clientes e equipe.`;
  }
  if (conv != null) return `Levantamento com base em ${conv} conversas reais.`;
  return null;
}

function footer(ctx: Ctx) {
  const { doc, margin, pageH, pageW, page } = ctx;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...C.faint);
  doc.text(BRAND.name, margin, pageH - 8);
  doc.text(`Página ${page}`, pageW - margin, pageH - 8, { align: "right" });
}

function ensure(ctx: Ctx, need: number) {
  if (ctx.y + need <= ctx.pageH - 16) return;
  footer(ctx);
  ctx.doc.addPage();
  ctx.page += 1;
  ctx.y = 22;
}

function setInk(ctx: Ctx, size: number, style: "normal" | "bold" | "italic" = "normal") {
  ctx.doc.setFontSize(size);
  ctx.doc.setFont("helvetica", style);
  ctx.doc.setTextColor(...C.ink);
}

function sectionTitle(ctx: Ctx, title: string, accent: readonly [number, number, number] = C.brand) {
  ensure(ctx, 14);
  ctx.y += 4;
  ctx.doc.setFillColor(...accent);
  ctx.doc.rect(ctx.margin, ctx.y - 4, 28, 1.2, "F");
  setInk(ctx, 13, "bold");
  ctx.doc.text(title, ctx.margin, ctx.y + 4);
  ctx.y += 10;
}

function paragraph(ctx: Ctx, text: string, size = 10.5) {
  setInk(ctx, size, "normal");
  const lines = ctx.doc.splitTextToSize(text, ctx.contentW) as string[];
  const lh = size * 0.45;
  for (const line of lines) {
    ensure(ctx, lh);
    ctx.doc.text(line, ctx.margin, ctx.y);
    ctx.y += lh;
  }
  ctx.y += 2;
}

function bulletList(ctx: Ctx, items: string[]) {
  const textX = ctx.margin + 5;
  const width = ctx.contentW - 7;
  const lh = 5;
  for (const item of items) {
    const lines = ctx.doc.splitTextToSize(item, width) as string[];
    ensure(ctx, lines.length * lh + 2);
    ctx.doc.setFillColor(...C.bullet);
    ctx.doc.circle(ctx.margin + 1.5, ctx.y - 1.1, 0.65, "F");
    setInk(ctx, 10, "normal");
    for (const line of lines) {
      ctx.doc.text(line, textX, ctx.y);
      ctx.y += lh;
    }
    ctx.y += 1;
  }
}

function highlightCard(ctx: Ctx, title: string, body: string) {
  setInk(ctx, 10, "bold");
  const bodyLines = ctx.doc.splitTextToSize(body, ctx.contentW - 12) as string[];
  const titleLines = ctx.doc.splitTextToSize(title, ctx.contentW - 12) as string[];
  const h = 10 + titleLines.length * 4.5 + bodyLines.length * 5 + 8;
  ensure(ctx, h);
  const y0 = ctx.y;
  ctx.doc.setDrawColor(...C.cardBorder);
  ctx.doc.setFillColor(...C.card);
  ctx.doc.roundedRect(ctx.margin, y0, ctx.contentW, h, 2.5, 2.5, "FD");
  let cy = y0 + 8;
  setInk(ctx, 9, "bold");
  ctx.doc.setTextColor(...C.muted);
  for (const t of titleLines) {
    ctx.doc.text(t, ctx.margin + 6, cy);
    cy += 4.5;
  }
  setInk(ctx, 11, "normal");
  ctx.doc.setTextColor(...C.ink);
  for (const line of bodyLines) {
    ctx.doc.text(line, ctx.margin + 6, cy);
    cy += 5;
  }
  ctx.y = y0 + h + 6;
}

function drawCover(ctx: Ctx, exp: PlaybookReportExport, logo: string | null) {
  const { doc, margin, pageW } = ctx;
  doc.setFillColor(...C.brand);
  doc.rect(0, 0, pageW, 48, "F");
  doc.setFillColor(...C.brandDark);
  doc.rect(0, 46, pageW, 2, "F");

  if (logo) {
    try {
      doc.addImage(logo, "PNG", pageW - margin - 22, 10, 20, 20);
    } catch {
      /* optional */
    }
  }

  doc.setTextColor(...C.white);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(BRAND.name.toUpperCase(), margin, 14);
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("Playbook de atendimento", margin, 26);
  doc.setFontSize(13);
  doc.setFont("helvetica", "normal");
  doc.text(exp.botName, margin, 36);

  ctx.y = 58;
  doc.setTextColor(...C.muted);
  doc.setFontSize(10);
  doc.text(formatDateBr(exp.createdAt), margin, ctx.y);
  ctx.y += 8;

  const sub = clientSubtitle(exp.meta);
  if (sub) {
    paragraph(ctx, sub, 10);
  }

  const domain = exp.meta?.Domínio;
  if (domain != null && String(domain) !== "indefinido") {
    doc.setTextColor(...C.brand);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text(`Foco: ${domain}`, margin, ctx.y);
    ctx.y += 8;
  }

  ctx.y += 4;
}

function sectionList(ctx: Ctx, title: string, items: string[] | undefined, accent?: readonly [number, number, number]) {
  if (!items?.length) return;
  sectionTitle(ctx, title, accent ?? C.brand);
  bulletList(ctx, items);
  ctx.y += 4;
}

function sectionText(ctx: Ctx, title: string, text: string | undefined) {
  if (!text?.trim()) return;
  sectionTitle(ctx, title);
  paragraph(ctx, text.trim());
  ctx.y += 2;
}

export async function renderPlaybookClientPdf(exp: PlaybookReportExport): Promise<import("jspdf").jsPDF> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margin = 18;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const logo = await loadLogoDataUrl();

  const ctx: Ctx = {
    doc,
    margin,
    contentW: pageW - margin * 2,
    pageH,
    pageW,
    y: 0,
    page: 1,
  };

  drawCover(ctx, exp, logo);

  const d = exp.draft;
  highlightCard(ctx, "Tom de voz recomendado", d.tone || "Tom ainda não identificado nesta amostra.");

  sectionList(ctx, "Recomendações", d.do, C.success);
  sectionList(ctx, "Pontos de atenção", d.dont, C.warn);
  sectionList(ctx, "Objeções mais frequentes", d.objections);
  sectionList(ctx, "Sinais de interesse do cliente", d.purchaseSignals);
  sectionList(ctx, "Gatilhos que funcionam", d.mentalTriggers);
  sectionList(ctx, "Boas aberturas", d.openings);
  sectionList(ctx, "Fechamentos eficazes", d.closes);
  sectionList(ctx, "Linhas que convertem", d.proposals);
  sectionText(ctx, "Duração e conversão", d.lengthVsConversion);
  sectionText(ctx, "Tempo até sinal de compra", d.timeToSignal);

  if (d.excerpts?.length) {
    sectionTitle(ctx, "Trechos de referência");
    for (const ex of d.excerpts.slice(0, 5)) {
      paragraph(ctx, `“${ex}”`, 10);
    }
  }

  ctx.y += 6;
  ensure(ctx, 20);
  doc.setDrawColor(...C.cardBorder);
  doc.line(margin, ctx.y, pageW - margin, ctx.y);
  ctx.y += 6;
  doc.setTextColor(...C.faint);
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "italic");
  const foot =
    "Documento gerado por inteligência artificial a partir de conversas reais. Revise antes de publicar no atendimento.";
  const fl = doc.splitTextToSize(foot, ctx.contentW) as string[];
  for (const line of fl) {
    doc.text(line, margin, ctx.y);
    ctx.y += 4;
  }

  footer(ctx);
  return doc;
}