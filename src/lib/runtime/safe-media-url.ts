import { manytalksBase } from "@/lib/env";

/** URL pública HTTPS (ou HTTP do host ManyTalks) para baixar mídia. Bloqueia loopback/RFC1918. */
export function assertSafeMediaUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("media_url vazia.");
  let u: URL;
  try {
    u = new URL(trimmed);
  } catch {
    throw new Error("media_url inválida.");
  }
  const manytalks = isManytalksHost(u.hostname);
  if (u.protocol !== "https:") {
    if (!(u.protocol === "http:" && manytalks)) {
      throw new Error("media_url precisa ser HTTPS (HTTP só no host ManyTalks).");
    }
  }
  if (!manytalks && isBlockedHost(u.hostname)) {
    throw new Error("media_url aponta para host interno.");
  }
  return u.toString();
}

export function isManytalksHost(hostname: string) {
  try {
    return hostname.toLowerCase() === new URL(manytalksBase()).hostname.toLowerCase();
  } catch {
    return false;
  }
}

function isBlockedHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "localhost." ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "0:0:0:0:0:0:0:1"
  ) {
    return true;
  }
  if (host.includes(":")) {
    return (
      host === "::1" ||
      host.startsWith("fe80:") ||
      host.startsWith("fc") ||
      host.startsWith("fd")
    );
  }
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}
