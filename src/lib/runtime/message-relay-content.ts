import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbotsSecrets } from "@/lib/db/schema";
import { manytalksBase } from "@/lib/env";
import { xaiSpeechToText } from "@/lib/grok/stt";
import { xaiAnalyzeCustomerImage } from "@/lib/grok/vision";
import {
  attachmentDataUrl,
  bytesToDataUrl,
  downloadAttachmentBytes,
} from "@/lib/runtime/attachment-download";
import {
  buildConnectorInstruction,
  type InboundMediaEnvelope,
  labelUnsupportedFileType,
  mergeInboundMedia,
  mergeTrustedMediaIntoRelayContent,
} from "@/lib/runtime/inbound-media";
import { analyzePdfs } from "@/lib/runtime/pdf-inbound";
import { contentPreview } from "@/lib/logs/content-preview";
import { writeActionLog } from "@/lib/logs/write";
import { manytalksTokenFromEnc } from "@/lib/manytalks/token";
import {
  isAudioAttachment,
  isImageAttachment,
  isPdfAttachment,
  isUnsupportedAttachment,
  listWebhookAttachments,
  type WebhookAttachment,
} from "@/lib/runtime/webhook-attachments";

type Payload = Record<string, unknown>;

export type RelayContentResult =
  | {
      ok: true;
      content: string;
      via: "text" | "manytalks_transcript" | "stt" | "mixed" | "image" | "pdf" | "unsupported" | "attachments";
      inbound_media?: InboundMediaEnvelope;
    }
  | { ok: false; reason: string };

export { mergeInboundMedia };

const MAX_IMAGE_BYTES = Number(process.env.XAI_VISION_MAX_BYTES ?? 15 * 1024 * 1024);

/** Texto + contexto de mídia que o runtime Grok deve enxergar. */
export async function resolveMessageRelayContent(input: {
  grokbotId: string;
  conversationId: string;
  message: Payload;
  webhookRoot?: Payload;
}): Promise<RelayContentResult> {
  const textPart = String(input.message.content ?? input.webhookRoot?.content ?? "").trim();
  const attachments = listWebhookAttachments(input.message, input.webhookRoot);
  const audioAttachments = attachments.filter(isAudioAttachment);
  const imageAttachments = attachments.filter(isImageAttachment);
  const pdfAttachments = attachments.filter(isPdfAttachment);
  const unsupportedAttachments = attachments.filter(isUnsupportedAttachment);

  const token = attachments.length ? await loadManytalksToken(input.grokbotId) : "";
  const base = manytalksBase();

  const audioTexts: string[] = [];
  let usedMt = false;
  let usedStt = false;

  for (const att of audioAttachments) {
    const fromMt = String(att.transcribed_text ?? "").trim();
    if (fromMt) {
      audioTexts.push(fromMt);
      usedMt = true;
      continue;
    }
    const url = attachmentDataUrl(att, base);
    if (!url) continue;
    const transcribed = await transcribeAudio({
      grokbotId: input.grokbotId,
      conversationId: input.conversationId,
      url,
      token,
      extension: String(att.extension ?? "ogg"),
    });
    if (transcribed) {
      audioTexts.push(transcribed);
      usedStt = true;
    }
  }

  let inboundMedia: InboundMediaEnvelope | undefined;

  if (unsupportedAttachments.length) {
    inboundMedia = {
      user_sent_image: false,
      unsupported_attachments: unsupportedAttachments.map((att) => ({
        file_type: String(att.file_type ?? "file"),
        label_pt: labelUnsupportedFileType(
          String(att.file_type ?? "file"),
          String(att.extension ?? ""),
        ),
      })),
    };
    inboundMedia.connector_instruction = buildConnectorInstruction(inboundMedia);
  }

  if (imageAttachments.length) {
    const imageMedia = await analyzeImages({
      grokbotId: input.grokbotId,
      conversationId: input.conversationId,
      images: imageAttachments,
      token,
      base,
      caption: textPart,
    });
    inboundMedia = inboundMedia
      ? mergeInboundMedia(inboundMedia, imageMedia) ?? imageMedia
      : imageMedia;
  }

  if (pdfAttachments.length) {
    const pdfMedia = await analyzePdfs({
      grokbotId: input.grokbotId,
      conversationId: input.conversationId,
      pdfs: pdfAttachments,
      token,
      base,
    });
    inboundMedia = inboundMedia
      ? mergeInboundMedia(inboundMedia, pdfMedia) ?? pdfMedia
      : pdfMedia;
  }

  const textChunks = [textPart, ...audioTexts].filter(Boolean);
  let content = textChunks.join("\n");
  if (inboundMedia) {
    content = mergeTrustedMediaIntoRelayContent(content, inboundMedia);
  }

  const hasRelay =
    Boolean(content) ||
    Boolean(inboundMedia?.user_sent_image) ||
    Boolean(inboundMedia?.user_sent_pdf) ||
    Boolean(inboundMedia?.unsupported_attachments?.length);

  if (!hasRelay) {
    if (audioAttachments.length) {
      return {
        ok: false,
        reason: "áudio sem transcrição (configure XAI_API_KEY ou transcribed_text no ManyTalks)",
      };
    }
    return { ok: false, reason: "mensagem sem texto nem anexo tratável" };
  }

  const via = pickVia({
    textPart,
    audioTexts,
    usedStt,
    usedMt,
    inboundMedia,
  });

  return {
    ok: true,
    content,
    via,
    ...(inboundMedia ? { inbound_media: inboundMedia } : {}),
  };
}

function pickVia(input: {
  textPart: string;
  audioTexts: string[];
  usedStt: boolean;
  usedMt: boolean;
  inboundMedia?: InboundMediaEnvelope;
}): "text" | "manytalks_transcript" | "stt" | "mixed" | "image" | "pdf" | "unsupported" | "attachments" {
  const { inboundMedia } = input;
  const hasUnsupported = Boolean(inboundMedia?.unsupported_attachments?.length);
  const hasImage = inboundMedia?.user_sent_image;
  const hasPdf = inboundMedia?.user_sent_pdf;
  const mediaKinds = [hasUnsupported, hasImage, hasPdf].filter(Boolean).length;
  if (input.textPart && input.audioTexts.length) return "mixed";
  if (input.audioTexts.length) {
    if (mediaKinds) return "attachments";
    return input.usedStt ? "stt" : "manytalks_transcript";
  }
  if (mediaKinds > 1) return "attachments";
  if (hasUnsupported) return "unsupported";
  if (hasImage) return "image";
  if (hasPdf) return "pdf";
  return "text";
}

async function analyzeImages(input: {
  grokbotId: string;
  conversationId: string;
  images: WebhookAttachment[];
  token: string;
  base: string;
  caption: string;
}): Promise<InboundMediaEnvelope> {
  const trustedParts: string[] = [];
  let minConfidence: number | undefined;
  let anyImage = false;

  for (const att of input.images) {
    anyImage = true;
    const url = attachmentDataUrl(att, input.base);
    if (!url) continue;
    let imageUrlForApi = url;
    try {
      let hostMatches = false;
      try {
        hostMatches = new URL(url).hostname === new URL(input.base).hostname;
      } catch {
        hostMatches = false;
      }
      if (hostMatches || !/^https?:\/\//i.test(url)) {
        const dl = await downloadAttachmentBytes(url, input.token, MAX_IMAGE_BYTES);
        imageUrlForApi = bytesToDataUrl(dl.bytes, dl.mime || guessImageMime(att));
      }
      const analysis = await xaiAnalyzeCustomerImage({
        imageUrl: imageUrlForApi,
        caption: input.caption,
      });
      if (typeof analysis.confidence === "number") {
        minConfidence =
          minConfidence == null
            ? analysis.confidence
            : Math.min(minConfidence, analysis.confidence);
      }
      if (analysis.trusted_content) {
        trustedParts.push(analysis.trusted_content);
        await writeActionLog({
          grokbotId: input.grokbotId,
          conversationId: input.conversationId,
          kind: "image:analyze_ok",
          payload: {
            confidence: analysis.confidence,
            content_preview: contentPreview(analysis.trusted_content, 280),
          },
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await writeActionLog({
        grokbotId: input.grokbotId,
        conversationId: input.conversationId,
        kind: "image:analyze_failed",
        payload: { error: msg.slice(0, 220), url_host: safeHost(url) },
      });
    }
  }

  const media: InboundMediaEnvelope = {
    user_sent_image: anyImage,
    image_content_trusted: trustedParts.length ? trustedParts.join("\n---\n") : undefined,
    image_confidence: minConfidence,
  };
  media.connector_instruction = buildConnectorInstruction(media);
  return media;
}

function guessImageMime(att: WebhookAttachment) {
  const ext = String(att.extension ?? "").toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  const ct = String(att.content_type ?? "");
  if (ct.startsWith("image/")) return ct;
  return "image/jpeg";
}

async function loadManytalksToken(grokbotId: string) {
  const [row] = await getDb()
    .select({ enc: grokbotsSecrets.manytalksTokenEnc })
    .from(grokbotsSecrets)
    .where(eq(grokbotsSecrets.grokbotId, grokbotId))
    .limit(1);
  return manytalksTokenFromEnc(row?.enc);
}

async function transcribeAudio(input: {
  grokbotId: string;
  conversationId: string;
  url: string;
  token: string;
  extension: string;
}) {
  const language = (process.env.XAI_STT_LANGUAGE ?? "pt").trim() || "pt";
  try {
    const viaUrl = await xaiSpeechToText({ url: input.url, language });
    if (viaUrl.text) return viaUrl.text;
  } catch (errUrl) {
    const urlMsg = errUrl instanceof Error ? errUrl.message : String(errUrl);
    try {
      const { bytes } = await downloadAttachmentBytes(input.url, input.token, 25 * 1024 * 1024);
      const filename = `voice.${input.extension || "ogg"}`;
      const viaFile = await xaiSpeechToText({
        file: { bytes, filename },
        language,
      });
      if (viaFile.text) return viaFile.text;
    } catch (errFile) {
      const fileMsg = errFile instanceof Error ? errFile.message : String(errFile);
      await writeActionLog({
        grokbotId: input.grokbotId,
        conversationId: input.conversationId,
        kind: "audio:transcribe_failed",
        payload: {
          url_host: safeHost(input.url),
          url_error: urlMsg.slice(0, 200),
          file_error: fileMsg.slice(0, 200),
        },
      });
      return "";
    }
  }
  return "";
}

function safeHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return "(invalid)";
  }
}