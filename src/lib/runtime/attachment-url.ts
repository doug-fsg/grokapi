import { manytalksBase } from "@/lib/env";

/** Corrige `data_url` quebrado em webhooks Chatwoot/ManyTalks (ex. `http://https/rails/...`). */
export function fixManytalksAttachmentUrl(url: string, base = manytalksBase()) {
  const u = url.trim();
  if (!u) return "";
  const host = base.replace(/\/$/, "");
  if (/^https?:\/\/https\//i.test(u)) {
    const path = u.replace(/^https?:\/\/https\//i, "");
    return `${host}/${path}`;
  }
  if (u.startsWith("/")) return `${host}${u}`;
  return u;
}