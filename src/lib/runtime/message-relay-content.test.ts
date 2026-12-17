import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fixManytalksAttachmentUrl } from "@/lib/runtime/attachment-url";
import { resolveMessageRelayContent } from "@/lib/runtime/message-relay-content";

describe("fixManytalksAttachmentUrl", () => {
  it("repara host http://https/…", () => {
    assert.equal(
      fixManytalksAttachmentUrl(
        "http://https/rails/active_storage/blobs/redirect/abc/voice.ogg",
        "https://app.manytalks.com.br",
      ),
      "https://app.manytalks.com.br/rails/active_storage/blobs/redirect/abc/voice.ogg",
    );
  });
});

describe("resolveMessageRelayContent", () => {
  it("usa texto puro sem anexo", async () => {
    const r = await resolveMessageRelayContent({
      grokbotId: "x",
      conversationId: "1",
      message: { content: " Olá " },
    });
    assert.deepEqual(r, { ok: true, content: "Olá", via: "text" });
  });

  it("encaminha PDF como unsupported quando o download falha", async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error("offline");
    };
    try {
      const r = await resolveMessageRelayContent({
        grokbotId: "x",
        conversationId: "1",
        message: {
          content: "",
          attachments: [
            {
              file_type: "file",
              extension: "pdf",
              data_url: "https://cdn.exemplo.test/x.pdf",
            },
          ],
        },
      });
      assert.equal(r.ok, true);
      if (r.ok) {
        assert.equal(r.content, "");
        assert.equal(r.via, "unsupported");
        assert.ok(r.inbound_media?.unsupported_attachments?.[0]?.label_pt === "PDF");
        assert.ok(r.inbound_media?.connector_instruction?.includes("Não finja"));
      }
    } finally {
      globalThis.fetch = orig;
    }
  });

  it("extrai texto de PDF inbound", async () => {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF();
    doc.text("Proposta comercial 555", 10, 10);
    const bytes = new Uint8Array(doc.output("arraybuffer"));
    const orig = globalThis.fetch;
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.includes("mini.pdf")) {
        return new Response(bytes, {
          status: 200,
          headers: { "content-type": "application/pdf" },
        });
      }
      return orig(input as never);
    };
    try {
      const r = await resolveMessageRelayContent({
        grokbotId: "x",
        conversationId: "1",
        message: {
          content: "",
          attachments: [
            {
              file_type: "file",
              extension: "pdf",
              data_url: "https://cdn.exemplo.test/mini.pdf",
            },
          ],
        },
      });
      assert.equal(r.ok, true);
      if (r.ok) {
        assert.equal(r.via, "pdf");
        assert.match(r.content, /Proposta comercial 555/);
        assert.ok(r.inbound_media?.user_sent_pdf);
        assert.match(r.inbound_media?.pdf_content_trusted ?? "", /Proposta comercial 555/);
      }
    } finally {
      globalThis.fetch = orig;
    }
  });

  it("prioriza transcribed_text do ManyTalks", async () => {
    const r = await resolveMessageRelayContent({
      grokbotId: "x",
      conversationId: "1",
      message: {
        content: "",
        attachments: [
          {
            file_type: "audio",
            data_url: "https://app.manytalks.com.br/rails/x.ogg",
            transcribed_text: "Quero falar com vendas",
          },
        ],
      },
    });
    assert.deepEqual(r, {
      ok: true,
      content: "Quero falar com vendas",
      via: "manytalks_transcript",
    });
  });
});