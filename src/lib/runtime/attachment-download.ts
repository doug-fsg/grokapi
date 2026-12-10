import { manytalksBase } from "@/lib/env";
import { fixManytalksAttachmentUrl } from "@/lib/runtime/attachment-url";

export async function downloadAttachmentBytes(
  dataUrl: string,
  manytalksToken: string,
  maxBytes: number,
) {
  const url = fixManytalksAttachmentUrl(dataUrl);
  if (!url) throw new Error("URL de anexo ausente");

  const headers: Record<string, string> = {};
  if (manytalksToken && isSameManytalksHost(url)) {
    headers.api_access_token = manytalksToken;
  }
  const res = await fetch(url, { headers, redirect: "follow" });
  if (!res.ok) {
    throw new Error(`download anexo HTTP ${res.status}`);
  }
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > maxBytes) {
    throw new Error(`anexo grande demais (${len} bytes; máx ${maxBytes})`);
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    throw new Error(`anexo grande demais (${buf.byteLength} bytes; máx ${maxBytes})`);
  }
  if (buf.byteLength < 1) throw new Error("anexo vazio");
  const mime = res.headers.get("content-type")?.split(";")[0]?.trim() || "";
  return { bytes: new Uint8Array(buf), mime, url };
}

export function attachmentDataUrl(att: { data_url?: unknown }, base = manytalksBase()) {
  return fixManytalksAttachmentUrl(String(att.data_url ?? ""), base);
}

function isSameManytalksHost(url: string) {
  try {
    const u = new URL(url);
    const b = new URL(manytalksBase());
    return u.hostname === b.hostname;
  } catch {
    return false;
  }
}

export function bytesToDataUrl(bytes: Uint8Array, mime: string) {
  const type = mime || "application/octet-stream";
  const b64 = Buffer.from(bytes).toString("base64");
  return `data:${type};base64,${b64}`;
}