import { xaiApiKey } from "@/lib/env";
import { fixManytalksAttachmentUrl } from "@/lib/runtime/attachment-url";

export type SttResult = {
  text: string;
  duration?: number;
};

const STT_ENDPOINT = "https://api.x.ai/v1/stt";
const DEFAULT_MODEL = "grok-voice-transcribe-2.0";

export async function xaiSpeechToText(input: {
  url?: string;
  file?: { bytes: Uint8Array; filename: string; mime?: string };
  language?: string;
  model?: string;
}): Promise<SttResult> {
  const key = xaiApiKey();
  if (!key) {
    throw new Error("XAI_API_KEY não configurada (necessária para transcrição de áudio).");
  }

  const form = new FormData();
  const model = (input.model ?? process.env.XAI_STT_MODEL ?? DEFAULT_MODEL).trim();
  form.append("model", model);
  if (input.language?.trim()) {
    form.append("language", input.language.trim());
    form.append("format", "true");
  }

  if (input.url?.trim()) {
    form.append("url", fixManytalksAttachmentUrl(input.url));
  } else if (input.file) {
    const mime = input.file.mime || guessAudioMime(input.file.filename);
    const blob = new Blob([Buffer.from(input.file.bytes)], { type: mime });
    form.append("file", blob, input.file.filename);
  } else {
    throw new Error("STT: informe url ou file.");
  }

  const res = await fetch(STT_ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    text?: string;
    duration?: number;
  };
  if (!res.ok) {
    throw new Error(`xAI STT ${res.status}: ${json.error?.message ?? "falha"}`);
  }
  const text = String(json.text ?? "").trim();
  return { text, duration: json.duration };
}

function guessAudioMime(filename: string) {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "ogg" || ext === "oga") return "audio/ogg";
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "m4a" || ext === "mp4") return "audio/mp4";
  if (ext === "wav") return "audio/wav";
  if (ext === "webm") return "audio/webm";
  return "application/octet-stream";
}