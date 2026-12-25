// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TextureFileError } from "#src/errors/TextureFileError.ts";
import { textureFile } from "../fixtures/textureFile.ts";

describe("TextureFile", () => {
  test("replaces the asset with a file in its format only, whatever the case", async() => {
    const received: [string, Uint8Array][] = [];
    const { file } = textureFile("textures/hero.png", {
      replace: async(id, bytes) => {
        received.push([id, bytes]);

        return { replaced: received.length === 1 };
      }
    });
    const upload = new File([new Uint8Array([1, 2])], "Hero.PNG");

    assert.equal(await file.replace(upload), true);
    assert.equal(await file.replace(upload), false);
    await assert.rejects(file.replace(new File([], "hero.jpg")), TextureFileError);
    assert.deepEqual(received, [
      ["sky", new Uint8Array([1, 2])],
      ["sky", new Uint8Array([1, 2])]
    ]);
  });

  test("downloads its bytes under the name and type of the asset", async() => {
    const { document, file } = textureFile("textures/Hero.PNG");
    assert.equal(file.download(), null);

    document.load(new Uint8Array([1, 2]));
    const download = file.download();

    assert.equal(download?.name, "Hero.PNG");
    assert.equal(download.blob.type, "image/png");
    assert.deepEqual(await download.blob.bytes(), new Uint8Array([1, 2]));
  });
});
