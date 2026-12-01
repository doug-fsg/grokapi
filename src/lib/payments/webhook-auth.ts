import { createHmac, timingSafeEqual } from "node:crypto";

export function sameSecret(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function verifyMercadoPagoWebhook(secret: string, id: string, requestId: string, signature: string) {
  const fields = new Map(signature.split(",").map((part) => {
    const [key, value] = part.trim().split("=", 2);
    return [key, value];
  }));
  const ts = fields.get("ts") ?? "";
  const digest = fields.get("v1") ?? "";
  if (!/^\d{10,16}$/.test(ts) || !/^[0-9a-f]{64}$/i.test(digest) || !requestId) return false;
  const signed = `id:${id.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const expected = createHmac("sha256", secret).update(signed).digest("hex");
  return sameSecret(expected, digest.toLowerCase());
}
