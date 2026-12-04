// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FONT_ID,
  createTextScene,
  text
} from "../../helpers/textScene.ts";

describe("font assets", () => {
  test("builds text before its font loads, then rebuilds it with the font", async() => {
    const { binding, loadFont } = createTextScene();
    assert.equal(text(binding, "title").font, null);

    await loadFont();

    const title = text(binding, "title");
    assert.notEqual(title.font, null);
    assert.ok(title.threeMesh.geometry.getAttribute("position").count > 0);
  });

  test("leases one font once for every component that draws with it", async() => {
    const { binding, assets, opened, released, loadFont } = createTextScene();
    await loadFont();
    assert.equal(text(binding, "title").font, text(binding, "subtitle").font);

    assets.dispose();

    assert.deepEqual(opened, [FONT_ID]);
    assert.deepEqual(released, [FONT_ID]);
  });
});
