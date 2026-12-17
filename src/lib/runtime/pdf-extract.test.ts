import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { jsPDF } from "jspdf";
import { extractPdfText } from "@/lib/runtime/pdf-extract";

describe("extractPdfText", () => {
  it("lê texto de um PDF gerado", async () => {
    const doc = new jsPDF();
    doc.text("Contrato 123 valor 99", 10, 10);
    const bytes = new Uint8Array(doc.output("arraybuffer"));
    const extracted = await extractPdfText(bytes);
    assert.ok(extracted.pages >= 1);
    assert.match(extracted.text, /Contrato 123/);
  });
});
