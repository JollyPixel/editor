// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TextureSource } from "../../../src/textures/import/TextureSource.ts";
import {
  TextureImportError
} from "../../../src/textures/import/errors/TextureImportError.ts";

function createSource(
  width: number,
  height: number
): TextureSource {
  return new TextureSource({
    canvas: Object.assign(document.createElement("canvas"), { width, height }),
    fileName: "art/grass.png",
    maxTextureSize: 64
  });
}

describe("TextureSource", () => {
  test("names an image within the maximum size, and rejects an empty or larger one", () => {
    const source = createSource(64, 32);
    assert.deepEqual(source.size, { x: 64, y: 32 });
    assert.equal(source.name.value, "grass");

    const undecoded = "Could not decode the image";
    const tooLarge = "Image exceeds the maximum texture size of 64×64";
    for (const [width, height, message] of [
      [0, 16, undecoded],
      [16, 0, undecoded],
      [65, 16, tooLarge],
      [16, 65, tooLarge]
    ] as const) {
      assert.throws(() => createSource(width, height), new TextureImportError(message));
    }
  });
});
