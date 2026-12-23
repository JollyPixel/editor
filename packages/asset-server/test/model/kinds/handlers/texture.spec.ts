// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AssetKindRegistry,
  textureAssetKind,
  TEXTURE_KIND
} from "#src/index.ts";
import { LiveAssetRoom } from "#src/testing/index.ts";
import { bytes } from "../../../helpers/bytes.ts";

// CONSTANTS
const kPngSignature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

async function preview(
  content: Uint8Array
) {
  const handler = textureAssetKind();
  const state = handler.create("a1");
  handler.load(state, content);
  assert.ok(handler.preview);

  return handler.preview(state);
}

describe("textureAssetKind", () => {
  test("claims the common image extensions with their content type", () => {
    const registry = new AssetKindRegistry([textureAssetKind()]);

    assert.deepEqual(registry.contentTypes(), {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
      ".gif": "image/gif",
      ".bmp": "image/bmp",
      ".ktx2": "image/ktx2"
    });
    assert.strictEqual(registry.resolve("textures/nested/deep.jpg").kind, TEXTURE_KIND);
    assert.strictEqual(registry.resolve("a.png.bak").kind, "binary");
  });

  test("honours a custom match list", () => {
    const registry = new AssetKindRegistry([
      textureAssetKind({ match: ["textures/**/*.png"] })
    ]);

    assert.strictEqual(registry.resolve("textures/a.png").kind, TEXTURE_KIND);
    assert.strictEqual(registry.resolve("sprites/a.png").kind, "binary");
  });

  test("sends its current bytes as the room snapshot", async() => {
    const handler = textureAssetKind();
    const room = new LiveAssetRoom(handler);
    handler.load(room.state, bytes("first"));

    await room.connect("A");
    handler.load(room.state, bytes("second"));
    await room.extension.reload();

    assert.deepEqual(
      room.take("A").map((message) => (message.type === "snapshot" ? message.data : message)),
      [bytes("first"), bytes("second")]
    );
  });

  test("previews the stored bytes of an image a browser shows", async() => {
    const images: Record<string, Uint8Array> = {
      "image/png": new Uint8Array([...kPngSignature, 0]),
      "image/jpeg": new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0]),
      "image/gif": bytes("GIF89a"),
      "image/webp": bytes("RIFF1234WEBPVP8 "),
      "image/bmp": bytes("BM00")
    };

    for (const [type, content] of Object.entries(images)) {
      assert.deepEqual(await preview(content), { type, bytes: content });
    }
  });

  test("has no preview for ktx2 or for an image over 2 MiB", async() => {
    const large = new Uint8Array(2 * 1024 * 1024 + 1);
    large.set(kPngSignature);

    assert.ok(await preview(large.subarray(0, -1)));
    assert.strictEqual(await preview(large), null);
    assert.strictEqual(
      await preview(new Uint8Array([0xAB, ...bytes("KTX 20"), 0xBB])),
      null
    );
  });
});
