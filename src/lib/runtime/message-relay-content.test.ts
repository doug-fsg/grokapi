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