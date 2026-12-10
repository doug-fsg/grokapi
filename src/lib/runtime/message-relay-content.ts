import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbotsSecrets } from "@/lib/db/schema";
import { manytalksBase } from "@/lib/env";
import { fixManytalksAttachmentUrl } from "@/lib/runtime/attachment-url";
import { xaiSpeechToText } from "@/lib/grok/stt";
import { writeActionLog } from "@/lib/logs/write";
import { manytalksTokenFromEnc } from "@/lib/manytalks/token";

type Payload = Record<string, unknown>;

export type RelayContentResult =
  | { ok: true; content: string; via: "text" | "manytalks_transcript" | "stt" | "mixed" }
  | { ok: false; reason: string };

/** Texto que o runtime Grok deve enxergar (áudio vira texto; sem metadado de anexo). */
export async function resolveMessageRelayContent(input: {
  grokbotId: string;
  conversationId: string;
  message: Payload;
  webhookRoot?: Payload;
}): Promise<RelayContentResult> {
  const textPart = String(input.message.content ?? input.webhookRoot?.content ?? "").trim();
  const audioAttachments = listAudioAttachments(input.message, input.webhookRoot);

  if (!audioAttachments.length) {
    if (!textPart) return { ok: false, reason: "mensagem sem texto" };
    return { ok: true, content: textPart, via: "text" };
  }

  const token = await loadManytalksToken(input.grokbotId);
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
    const url = audioDownloadUrl(att, base);
    if (!url) continue;
    const transcribed = await transcribeAttachment({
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

  const chunks = [textPart, ...audioTexts].filter(Boolean);
  if (!chunks.length) {
    return {
      ok: false,
      reason: "áudio sem transcrição (configure XAI_API_KEY ou transcribed_text no ManyTalks)",
    };
  }

  const via: "text" | "manytalks_transcript" | "stt" | "mixed" =
    textPart && audioTexts.length
      ? "mixed"
      : usedStt
        ? "stt"
        : usedMt
          ? "manytalks_transcript"
          : "text";

  return { ok: true, content: chunks.join("\n"), via };
}

function listAudioAttachments(message: Payload, root?: Payload): AudioAtt[] {
  const raw = [
    ...(Array.isArray(message.attachments) ? message.attachments : []),
    ...(Array.isArray(root?.attachments) ? root!.attachments! : []),
  ];
  const out: AudioAtt[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const att = item as Payload;
    if (!isAudioAttachment(att)) continue;
    const id = String(att.id ?? att.data_url ?? out.length);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      transcribed_text: att.transcribed_text,
      data_url: att.data_url,
      extension: att.extension,
      content_type: att.content_type,
    });
  }
  return out;
}

type AudioAtt = {
  transcribed_text?: unknown;
  data_url?: unknown;
  extension?: unknown;
  content_type?: unknown;
};

function isAudioAttachment(att: Payload) {
  const ft = att.file_type;
  if (ft === "audio" || ft === 1 || ft === "1") return true;
  const ct = String(att.content_type ?? "").toLowerCase();
  return ct.startsWith("audio/");
}

function audioDownloadUrl(att: AudioAtt, base: string) {
  return fixManytalksAttachmentUrl(String(att.data_url ?? ""), base);
}

async function loadManytalksToken(grokbotId: string) {
  const [row] = await getDb()
    .select({ enc: grokbotsSecrets.manytalksTokenEnc })
    .from(grokbotsSecrets)
    .where(eq(grokbotsSecrets.grokbotId, grokbotId))
    .limit(1);
  return manytalksTokenFromEnc(row?.enc);
}

async function transcribeAttachment(input: {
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
      const bytes = await downloadAudio(input.url, input.token);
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

async function downloadAudio(url: string, manytalksToken: string) {
  const headers: Record<string, string> = {};
  if (manytalksToken && isSameManytalksHost(url)) {
    headers.api_access_token = manytalksToken;
  }
  const res = await fetch(url, { headers, redirect: "follow" });
  if (!res.ok) {
    throw new Error(`download áudio HTTP ${res.status}`);
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength < 1) throw new Error("download áudio vazio");
  return new Uint8Array(buf);
}

function isSameManytalksHost(url: string) {
  try {
    const u = new URL(url);
    const base = new URL(manytalksBase());
    return u.hostname === base.hostname;
  } catch {
    return false;
  }
}

function safeHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return "(invalid)";
  }
}