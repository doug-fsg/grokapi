import type { createManytalksClient } from "@/lib/manytalks/client";
import { isManytalksHost, assertSafeMediaUrl } from "@/lib/runtime/safe-media-url";
import { ManytalksSendErrorException, parseManytalksSendError } from "@/lib/manytalks/send-errors";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AUDIO_BYTES = 16 * 1024 * 1024;
const MAX_FILE_BYTES = 16 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp4",
  "audio/aac",
  "audio/amr",
  "audio/wav",
  "audio/webm",
  "audio/opus",
  "application/pdf",
]);

const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  amr: "audio/amr",
  wav: "audio/wav",
  webm: "audio/webm",
  opus: "audio/opus",
  pdf: "application/pdf",
};

export type SendMediaInput = {
  mediaUrl: string;
  content?: string;
  filename?: string;
  manytalksToken: string;
};

export async function sendConversationMedia(
  client: ReturnType<typeof createManytalksClient>,
  conversationId: string | number,
  input: SendMediaInput,
) {
  const url = assertSafeMediaUrl(input.mediaUrl);
  const hintedName = sanitizeFilename(input.filename || filenameFromUrl(url), "arquivo");
  const file = await downloadPublicMedia(url, input.manytalksToken, hintedName);
  try {
    await client.sendMessageWithAttachment(conversationId, {
      content: input.content?.trim() ?? "",
      filename: file.filename,
      bytes: file.bytes,
      mime: file.mime,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ManytalksSendErrorException(parseManytalksSendError(msg));
  }
  return { ok: true, filename: file.filename, mime: file.mime, bytes: file.bytes.byteLength };
}

export function mediaKindFromMime(mime: string): "image" | "audio" | "pdf" | "file" {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "application/pdf") return "pdf";
  return "file";
}

function maxBytesForMime(mime: string) {
  if (mime.startsWith("image/")) return MAX_IMAGE_BYTES;
  if (mime.startsWith("audio/")) return MAX_AUDIO_BYTES;
  return MAX_FILE_BYTES;
}

async function downloadPublicMedia(url: string, token: string, hintedName: string, hops = 0) {
  const headers: Record<string, string> = {};
  try {
    if (token && isManytalksHost(new URL(url).hostname)) {
      headers.api_access_token = token;
    }
  } catch {
    /* ignore */
  }
  const res = await fetch(url, { headers, redirect: "manual" });
  if (res.status >= 300 && res.status < 400) {
    if (hops >= MAX_REDIRECTS) throw new Error("mídia: muitos redirects");
    const loc = res.headers.get("location");
    if (!loc) throw new Error("mídia: redirect sem Location");
    const next = assertSafeMediaUrl(new URL(loc, url).toString());
    return downloadPublicMedia(next, token, hintedName, hops + 1);
  }
  if (!res.ok) throw new Error(`download mídia HTTP ${res.status}`);

  const headerMime = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const filename = sanitizeFilename(
    filenameFromContentDisposition(res.headers.get("content-disposition")) || hintedName,
    hintedName,
  );
  const mime = resolveMime(filename, headerMime);
  if (!ALLOWED_MIMES.has(mime)) {
    throw new Error(`tipo de mídia não permitido (${mime || "desconhecido"}). Use imagem, áudio ou PDF.`);
  }
  const maxBytes = maxBytesForMime(mime);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new Error(`arquivo grande demais (${len} bytes; máx ${maxBytes})`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    throw new Error(`arquivo grande demais (${buf.byteLength} bytes; máx ${maxBytes})`);
  }
  if (buf.byteLength < 1) throw new Error("arquivo vazio");
  return { bytes: new Uint8Array(buf), mime, filename };
}

function resolveMime(filename: string, headerMime: string) {
  const header = headerMime === "image/jpg" ? "image/jpeg" : headerMime;
  if (ALLOWED_MIMES.has(header)) return header;
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return EXT_MIME[ext] ?? header;
}

function filenameFromUrl(url: string) {
  try {
    const last = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
    if (last && last.includes(".")) return last;
  } catch {
    /* ignore */
  }
  return "";
}

function filenameFromContentDisposition(header: string | null) {
  if (!header) return "";
  const star = header.match(/filename\*=(?:UTF-8'')?([^;]+)/i);
  if (star?.[1]) return decodeURIComponent(star[1].replace(/"/g, "").trim());
  const plain = header.match(/filename="?([^";]+)"?/i);
  return plain?.[1]?.trim() ?? "";
}

export function sanitizeFilename(name: string, fallback: string) {
  const base = name.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80);
  if (base && base !== "." && base !== "..") return base;
  return fallback || "arquivo";
}
