import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertSafeMediaUrl } from "@/lib/runtime/safe-media-url";

describe("assertSafeMediaUrl", () => {
  it("aceita HTTPS público", () => {
    assert.equal(
      assertSafeMediaUrl("https://cdn.exemplo.com/catalogo.pdf"),
      "https://cdn.exemplo.com/catalogo.pdf",
    );
  });

  it("rejeita localhost e RFC1918", () => {
    assert.throws(() => assertSafeMediaUrl("https://127.0.0.1/x.pdf"), /interno/);
    assert.throws(() => assertSafeMediaUrl("https://10.0.0.8/x.pdf"), /interno/);
    assert.throws(() => assertSafeMediaUrl("http://localhost/x.png"), /HTTPS/);
  });
});
