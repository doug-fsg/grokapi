/** Confiança mínima para repassar leitura da imagem ao Grok. */
export const IMAGE_TRUST_THRESHOLD = 0.98;

/**
 * Copia leitura confiável da imagem para `manytalks.content` (rotinas que só leem content).
 * Mantém `inbound_media` para quem quiser metadado/instrução.
 */
export function mergeTrustedImageIntoRelayContent(
  content: string,
  inboundMedia?: InboundMediaEnvelope | null,
): string {
  return mergeTrustedMediaIntoRelayContent(content, inboundMedia);
}

export function mergeTrustedMediaIntoRelayContent(
  content: string,
  inboundMedia?: InboundMediaEnvelope | null,
): string {
  const extras = [
    inboundMedia?.image_content_trusted,
    inboundMedia?.pdf_content_trusted,
  ]
    .map((s) => s?.trim())
    .filter((s): s is string => Boolean(s));
  let base = content.trim();
  for (const extra of extras) {
    if (!extra) continue;
    if (!base) {
      base = extra;
      continue;
    }
    if (!base.includes(extra)) base = `${base}\n${extra}`;
  }
  return base;
}

export type UnsupportedAttachment = {
  file_type: string;
  label_pt: string;
};

export type InboundMediaEnvelope = {
  user_sent_image: boolean;
  /** Texto/fatos da imagem — só preenchido se confidence ≥ IMAGE_TRUST_THRESHOLD. */
  image_content_trusted?: string;
  image_confidence?: number;
  user_sent_pdf?: boolean;
  /** Texto extraído do PDF (camada de texto; scans vazios não entram). */
  pdf_content_trusted?: string;
  pdf_pages?: number;
  pdf_filename?: string;
  unsupported_attachments?: UnsupportedAttachment[];
  /** Orientação do conector; o runtime deve seguir ao responder. */
  connector_instruction?: string;
};

const UNSUPPORTED_LABELS: Record<string, string> = {
  video: "vídeo",
  file: "arquivo/documento",
  location: "localização",
  contact: "cartão de contato",
  fallback: "anexo",
  share: "link compartilhado",
  embed: "conteúdo incorporado",
  ig_reel: "reel do Instagram",
  ig_post: "publicação do Instagram",
  ig_story: "story do Instagram",
  story_mention: "menção em story",
};

export function labelUnsupportedFileType(fileType: string, extension?: string) {
  const ft = fileType.toLowerCase();
  const base = UNSUPPORTED_LABELS[ft] ?? "arquivo";
  const ext = (extension ?? "").toLowerCase();
  if (ft === "file" && ext) {
    if (ext === "pdf") return "PDF";
    return `${base} (.${ext})`;
  }
  return base;
}

export function buildConnectorInstruction(media: InboundMediaEnvelope): string | undefined {
  const parts: string[] = [];
  const unsupported = media.unsupported_attachments ?? [];
  if (unsupported.length) {
    const labels = [...new Set(unsupported.map((u) => u.label_pt))].join(", ");
    parts.push(
      `O cliente enviou ${unsupported.length > 1 ? "arquivos" : "um arquivo"} que este sistema não lê automaticamente (${labels}). ` +
        "Não finja que leu o conteúdo. Responda como atendente: peça educadamente que explique em texto o que precisa, ou envie uma foto nítida / outro formato que você consiga ajudar.",
    );
  }
  if (media.user_sent_pdf) {
    if (media.pdf_content_trusted?.trim()) {
      parts.push(
        "O cliente enviou PDF. Use apenas `inbound_media.pdf_content_trusted` (também em `manytalks.content`) como fonte factual; não invente cláusulas, valores ou nomes que não estejam no texto extraído.",
      );
    } else {
      parts.push(
        "O cliente enviou PDF, mas não havia texto extraível (provável scan/imagem). Não finja que leu. Peça educadamente fotos nítidas das páginas ou um PDF com texto selecionável.",
      );
    }
  }
  if (media.user_sent_image) {
    if (media.image_content_trusted?.trim()) {
      parts.push(
        "O cliente enviou imagem. Use apenas `inbound_media.image_content_trusted` como fonte factual do que aparece na foto; não invente detalhes além disso.",
      );
    } else {
      parts.push(
        "O cliente enviou imagem, mas a leitura automática não atingiu confiança suficiente. Não descreva o que há na foto. Peça educadamente uma foto mais nítida ou que explique em texto o que precisa.",
      );
    }
  }
  if (!parts.length) return undefined;
  return parts.join(" ");
}

export function mergeInboundMedia(
  prev?: InboundMediaEnvelope | null,
  next?: InboundMediaEnvelope | null,
): InboundMediaEnvelope | undefined {
  if (!prev && !next) return undefined;
  if (!prev) return next ?? undefined;
  if (!next) return prev;

  const unsupported = [
    ...(prev.unsupported_attachments ?? []),
    ...(next.unsupported_attachments ?? []),
  ];
  const trustedChunks = [prev.image_content_trusted, next.image_content_trusted].filter(
    (s): s is string => Boolean(s?.trim()),
  );
  const pdfChunks = [prev.pdf_content_trusted, next.pdf_content_trusted].filter(
    (s): s is string => Boolean(s?.trim()),
  );
  const confidences = [prev.image_confidence, next.image_confidence].filter(
    (n): n is number => typeof n === "number",
  );
  const pdfPages = [prev.pdf_pages, next.pdf_pages].filter(
    (n): n is number => typeof n === "number",
  );

  const merged: InboundMediaEnvelope = {
    user_sent_image: prev.user_sent_image || next.user_sent_image,
    user_sent_pdf: Boolean(prev.user_sent_pdf || next.user_sent_pdf),
    unsupported_attachments: unsupported.length ? unsupported : undefined,
    image_content_trusted: trustedChunks.length ? trustedChunks.join("\n---\n") : undefined,
    image_confidence: confidences.length ? Math.min(...confidences) : undefined,
    pdf_content_trusted: pdfChunks.length ? pdfChunks.join("\n---\n") : undefined,
    pdf_pages: pdfPages.length ? pdfPages.reduce((a, b) => a + b, 0) : undefined,
    pdf_filename: next.pdf_filename || prev.pdf_filename,
  };
  merged.connector_instruction = buildConnectorInstruction(merged);
  return merged;
}