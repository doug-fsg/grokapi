/**
 * Smoke: XAI_API_KEY + POST /v1/stt (áudio público curto em inglês).
 * Uso: pnpm exec tsx scripts/test-stt-smoke.ts
 */
import { loadEnvFile } from "../src/lib/load-env";
import { xaiConfigured } from "../src/lib/env";
import { xaiSpeechToText } from "../src/lib/grok/stt";

/** Amostra curta (fala) — domínio estável para teste de URL. */
const SAMPLE_AUDIO_URL =
  "https://cdn.openai.com/API/docs/audio/alloy.wav";

async function main() {
  loadEnvFile();
  if (!xaiConfigured()) {
    console.error("FAIL: XAI_API_KEY ausente no .env");
    process.exit(1);
  }
  console.log("OK: XAI_API_KEY carregada (prefixo:", maskKey(process.env.XAI_API_KEY), ")");

  const result = await xaiSpeechToText({
    url: SAMPLE_AUDIO_URL,
    language: "en",
  });
  const text = result.text.trim();
  if (!text) {
    console.error("FAIL: STT retornou texto vazio");
    process.exit(1);
  }
  console.log("OK: STT transcreveu", text.length, "chars");
  console.log("Amostra:", text.slice(0, 120) + (text.length > 120 ? "…" : ""));
  if (result.duration != null) console.log("Duração:", result.duration, "s");
}

function maskKey(key: string | undefined) {
  const k = (key ?? "").trim();
  if (k.length < 8) return "(curta)";
  return `${k.slice(0, 4)}…${k.slice(-4)}`;
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error("FAIL:", msg.replace(/xai-[a-zA-Z0-9_-]+/gi, "xai-***"));
  process.exit(1);
});