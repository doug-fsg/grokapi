import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildConnectorInstruction,
  IMAGE_TRUST_THRESHOLD,
  labelUnsupportedFileType,
  mergeInboundMedia,
  mergeTrustedImageIntoRelayContent,
} from "@/lib/runtime/inbound-media";

describe("labelUnsupportedFileType", () => {
  it("identifica PDF", () => {
    assert.equal(labelUnsupportedFileType("file", "pdf"), "PDF");
  });
});

describe("buildConnectorInstruction", () => {
  it("instrui pedir texto para anexo não lido", () => {
    const s = buildConnectorInstruction({
      user_sent_image: false,
      unsupported_attachments: [{ file_type: "file", label_pt: "vídeo" }],
    });
    assert.ok(s?.includes("não lê automaticamente"));
    assert.ok(s?.includes("Não finja"));
  });

  it("instrui usar texto extraído do PDF", () => {
    const s = buildConnectorInstruction({
      user_sent_image: false,
      user_sent_pdf: true,
      pdf_content_trusted: "Cláusula 1",
    });
    assert.ok(s?.includes("pdf_content_trusted"));
  });

  it("imagem sem confiança não descreve foto", () => {
    const s = buildConnectorInstruction({ user_sent_image: true });
    assert.ok(s?.includes("não atingiu confiança"));
  });
});

describe("mergeInboundMedia", () => {
  it("une unsupported e imagem", () => {
    const m = mergeInboundMedia(
      {
        user_sent_image: false,
        unsupported_attachments: [{ file_type: "file", label_pt: "PDF" }],
      },
      { user_sent_image: true, image_content_trusted: "Texto legível", image_confidence: 0.99 },
    );
    assert.equal(m?.user_sent_image, true);
    assert.equal(m?.unsupported_attachments?.length, 1);
    assert.equal(m?.image_content_trusted, "Texto legível");
  });
});

describe("mergeTrustedImageIntoRelayContent", () => {
  it("copia trusted quando content vazio", () => {
    assert.equal(
      mergeTrustedImageIntoRelayContent("", {
        user_sent_image: true,
        image_content_trusted: "Recibo R$ 10",
      }),
      "Recibo R$ 10",
    );
  });

  it("concatena legenda e trusted", () => {
    assert.equal(
      mergeTrustedImageIntoRelayContent("Olha isso", {
        user_sent_image: true,
        image_content_trusted: "Total 10",
      }),
      "Olha isso\nTotal 10",
    );
  });
});

describe("IMAGE_TRUST_THRESHOLD", () => {
  it("é 0.98", () => {
    assert.equal(IMAGE_TRUST_THRESHOLD, 0.98);
  });
});