// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FONT_ID,
  createTextScene,
  text
} from "../helpers/textScene.ts";

describe("EditAssets", () => {
  test("builds a component whose asset is gone, without the asset", () => {
    const { binding, opened } = createTextScene({ fontInCatalog: false });

    assert.equal(text(binding, "title").font, null);
    assert.deepEqual(opened, []);
  });

  test("rebuilds with the asset once it is back in the catalog", async() => {
    const { binding, opened, restoreFont, loadFont } = createTextScene({
      fontInCatalog: false
    });

    restoreFont();
    await loadFont();

    assert.deepEqual(opened, [FONT_ID]);
    assert.notEqual(text(binding, "title").font, null);
  });

  test("drops the asset from the scene when it is deleted while open", async() => {
    const { binding, deleteFont, loadFont } = createTextScene();
    await loadFont();

    deleteFont();

    assert.equal(text(binding, "title").font, null);
  });

  test("builds the component without its asset and logs once when the asset fails to open", () => {
    const { binding, log } = createTextScene({
      fontOpenError: new Error("The font file is corrupt.")
    });

    binding.refreshAsset(FONT_ID);

    assert.equal(text(binding, "title").font, null);
    assert.deepEqual(log, [
      `"${FONT_ID}.ttf" could not load: The font file is corrupt.`
    ]);
  });
});
