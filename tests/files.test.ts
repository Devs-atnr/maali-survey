import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decodePngDataUrl,
  detectImageType,
  isSafeStorageKey,
} from "../app/services/storage/files.ts";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

describe("file validation", () => {
  it("detects image types from their bytes, not their names", () => {
    assert.equal(detectImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(detectImageType(PNG), "image/png");
    assert.equal(
      detectImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")),
      "image/webp",
    );
    assert.equal(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
    assert.equal(detectImageType(new TextEncoder().encode("%PDF-1.7")), null);
  });

  it("rejects storage keys that could escape the storage folder", () => {
    assert.equal(isSafeStorageKey("shops/a/surveys/b/photos/c.jpg"), true);
    assert.equal(isSafeStorageKey("../etc/passwd"), false);
    assert.equal(isSafeStorageKey("shops/../../x"), false);
    assert.equal(isSafeStorageKey("/absolute/path"), false);
    assert.equal(isSafeStorageKey("shops//double"), false);
  });

  it("accepts only real PNG signature data URLs", () => {
    const valid = `data:image/png;base64,${Buffer.from(PNG).toString("base64")}`;
    assert.equal(decodePngDataUrl(valid).length, PNG.length);
    assert.throws(() => decodePngDataUrl("data:image/png;base64,PHN2Zz4="), /could not be read/);
    assert.throws(() => decodePngDataUrl("data:text/html;base64,AAAA"), /could not be read/);
  });
});
