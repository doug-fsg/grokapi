type Payload = Record<string, unknown>;

export type WebhookAttachment = {
  id?: unknown;
  file_type?: unknown;
  data_url?: unknown;
  extension?: unknown;
  content_type?: unknown;
  transcribed_text?: unknown;
};

export function listWebhookAttachments(message: Payload, root?: Payload): WebhookAttachment[] {
  const raw = [
    ...(Array.isArray(message.attachments) ? message.attachments : []),
    ...(Array.isArray(root?.attachments) ? root!.attachments! : []),
  ];
  const out: WebhookAttachment[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const att = item as WebhookAttachment;
    const id = String(att.id ?? att.data_url ?? out.length);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(att);
  }
  return out;
}

function fileTypeOf(att: WebhookAttachment) {
  return String(att.file_type ?? "").toLowerCase();
}

function contentTypeOf(att: WebhookAttachment) {
  return String(att.content_type ?? "").toLowerCase();
}

export function isAudioAttachment(att: WebhookAttachment) {
  const ft = att.file_type;
  if (ft === "audio" || ft === 1 || ft === "1") return true;
  return contentTypeOf(att).startsWith("audio/");
}

export function isImageAttachment(att: WebhookAttachment) {
  const ft = att.file_type;
  if (ft === "image" || ft === 0 || ft === "0") return true;
  return contentTypeOf(att).startsWith("image/");
}

export function isPdfAttachment(att: WebhookAttachment) {
  const ext = String(att.extension ?? "").toLowerCase();
  const ct = contentTypeOf(att);
  if (ct === "application/pdf" || ext === "pdf") return true;
  const url = String(att.data_url ?? "").toLowerCase();
  return url.includes(".pdf");
}

export function isUnsupportedAttachment(att: WebhookAttachment) {
  if (isAudioAttachment(att) || isImageAttachment(att) || isPdfAttachment(att)) return false;
  const ft = fileTypeOf(att);
  if (!ft && !att.data_url && !att.extension) return false;
  return true;
}