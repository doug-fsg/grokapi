import { xaiApiKey } from "@/lib/env";
import { IMAGE_TRUST_THRESHOLD } from "@/lib/runtime/inbound-media";

export type ImageAnalysis = {
  confidence: number;
  /** Só preenchido pelo servidor se confidence ≥ threshold. */
  trusted_content: string | null;
};

const DEFAULT_MODEL = "grok-4-1-fast-non-reasoning";

const ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    confidence: {
      type: "number",
      description:
        "Confiança de 0 a 1 de que o campo factual_content está correto e completo para atendimento.",
    },
    factual_content: {
      type: ["string", "null"],
      description:
        "Texto visível transcrito literalmente + fatos objetivos inequívocos (sem inferências). Null se não tiver certeza quase total.",
    },
  },
  required: ["confidence", "factual_content"],
  additionalProperties: false,
} as const;

export async function xaiAnalyzeCustomerImage(input: {
  imageUrl: string;
  caption?: string;
}): Promise<ImageAnalysis> {
  const key = xaiApiKey();
  if (!key) {
    throw new Error("XAI_API_KEY não configurada (necessária para leitura de imagens).");
  }
  const model = (process.env.XAI_VISION_MODEL ?? DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const caption = input.caption?.trim() ?? "";

  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: "system",
          content:
            "Você analisa imagens de clientes em atendimento WhatsApp. Seja conservador: " +
            "confidence só pode ser ≥ 0.98 se o texto na imagem for nitidamente legível ou o fato for inequívoco. " +
            "Nunca invente preços, nomes de produtos, diagnósticos ou intenções. " +
            "factual_content: apenas texto visível (transcrição literal) e descrição objetiva mínima; use null se houver dúvida.",
        },
        {
          role: "user",
          content: [
            {
              type: "input_image",
              image_url: input.imageUrl,
            },
            {
              type: "input_text",
              text:
                (caption ? `Legenda do cliente: ${caption}\n\n` : "") +
                "Analise a imagem e responda no JSON solicitado.",
            },
          ],
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "image_analysis",
          strict: true,
          schema: ANALYSIS_SCHEMA,
        },
      },
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    choices?: { message?: { content?: string | null } }[];
  };
  if (!res.ok) {
    throw new Error(`xAI vision ${res.status}: ${json.error?.message ?? "falha"}`);
  }
  const raw = json.choices?.[0]?.message?.content;
  if (!raw) return { confidence: 0, trusted_content: null };

  let parsed: { confidence?: number; factual_content?: string | null };
  try {
    parsed = JSON.parse(raw) as typeof parsed;
  } catch {
    return { confidence: 0, trusted_content: null };
  }

  const confidence = clamp01(Number(parsed.confidence));
  const factual = String(parsed.factual_content ?? "").trim();
  if (confidence < IMAGE_TRUST_THRESHOLD || !factual) {
    return { confidence, trusted_content: null };
  }
  return { confidence, trusted_content: factual };
}

function clamp01(n: number) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}