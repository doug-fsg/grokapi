import { contentPreview } from "@/lib/logs/content-preview";

export function buildToolLogPayload(
  name: string,
  args: Record<string, unknown>,
  result: unknown,
  ok: boolean,
) {
  const base: Record<string, unknown> = { ok, args, result };
  if (name === "send_reply" || name === "send_media") {
    const text = String(args.content ?? args.media_url ?? "");
    if (text) base.outbound_preview = contentPreview(text, 400);
  }
  if (name === "send_payment_checkout" && result && typeof result === "object") {
    base.checkout = result;
  }
  return base;
}