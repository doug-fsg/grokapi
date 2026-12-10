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

  it("encaminha PDF como unsupported sem texto", async () => {
    const r = await resolveMessageRelayContent({
      grokbotId: "x",
      conversationId: "1",
      message: {
        content: "",
        attachments: [
          {
            file_type: "file",
            extension: "pdf",
            data_url: "https://app.manytalks.com.br/x.pdf",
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