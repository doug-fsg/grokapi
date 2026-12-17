import { extractText } from "unpdf";

const MAX_CHARS = Number(process.env.XAI_PDF_MAX_CHARS ?? 12_000);
const EXTRACT_TIMEOUT_MS = 12_000;

export async function extractPdfText(bytes: Uint8Array): Promise<{
  text: string;
  pages: number;
}> {
  const data = new Uint8Array(bytes);
  const extracted = await Promise.race([
    extractText(data, { mergePages: true }),
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("timeout ao ler PDF")), EXTRACT_TIMEOUT_MS);
    }),
  ]);
  const raw = String(extracted.text ?? "").replace(/\u0000/g, "").trim();
  const collapsed = raw.replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const text =
    collapsed.length > MAX_CHARS
      ? `${collapsed.slice(0, MAX_CHARS)}\n…[PDF truncado]`
      : collapsed;
  return { text, pages: extracted.totalPages };
}
