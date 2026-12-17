import { attachmentDataUrl, downloadAttachmentBytes } from "@/lib/runtime/attachment-download";
import {
  buildConnectorInstruction,
  type InboundMediaEnvelope,
} from "@/lib/runtime/inbound-media";
import { extractPdfText } from "@/lib/runtime/pdf-extract";
import { contentPreview } from "@/lib/logs/content-preview";
import { writeActionLog } from "@/lib/logs/write";
import type { WebhookAttachment } from "@/lib/runtime/webhook-attachments";

const MAX_PDF_BYTES = Number(process.env.XAI_PDF_MAX_BYTES ?? 15 * 1024 * 1024);

export async function analyzePdfs(input: {
  grokbotId: string;
  conversationId: string;
  pdfs: WebhookAttachment[];
  token: string;
  base: string;
}): Promise<InboundMediaEnvelope> {
  const texts: string[] = [];
  let pages = 0;
  let emptyCount = 0;
  let filename: string | undefined;
  const failed: InboundMediaEnvelope["unsupported_attachments"] = [];

  for (const att of input.pdfs) {
    const url = attachmentDataUrl(att, input.base);
    const name = String(att.extension ?? "pdf");
    filename = filename ?? (name === "pdf" ? "documento.pdf" : `documento.${name}`);
    if (!url) {
      failed.push({ file_type: "file", label_pt: "PDF" });
      continue;
    }
    try {
      const dl = await downloadAttachmentBytes(url, input.token, MAX_PDF_BYTES);
      const extracted = await extractPdfText(dl.bytes);
      pages += extracted.pages;
      if (extracted.text) {
        texts.push(extracted.text);
        await logPdf(input, "pdf:extract_ok", {
          pages: extracted.pages,
          chars: extracted.text.length,
          content_preview: contentPreview(extracted.text, 280),
        });
      } else {
        emptyCount += 1;
        await logPdf(input, "pdf:extract_empty", {
          pages: extracted.pages,
          url_host: safeHost(url),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failed.push({ file_type: "file", label_pt: "PDF" });
      await logPdf(input, "pdf:extract_failed", {
        error: msg.slice(0, 220),
        url_host: safeHost(url),
      });
    }
  }

  const parsed = texts.length > 0 || emptyCount > 0;
  const media: InboundMediaEnvelope = {
    user_sent_image: false,
    user_sent_pdf: parsed,
    pdf_content_trusted: texts.length ? texts.join("\n---\n") : undefined,
    pdf_pages: pages || undefined,
    pdf_filename: parsed ? filename : undefined,
    unsupported_attachments: failed.length ? failed : undefined,
  };
  media.connector_instruction = buildConnectorInstruction(media);
  return media;
}

async function logPdf(
  input: { grokbotId: string; conversationId: string },
  kind: string,
  payload: Record<string, unknown>,
) {
  try {
    await writeActionLog({
      grokbotId: input.grokbotId,
      conversationId: input.conversationId,
      kind,
      payload,
    });
  } catch {
    /* log não deve derrubar a leitura do PDF */
  }
}

function safeHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return "(invalid)";
  }
}
