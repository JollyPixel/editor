// Import Node.js Dependencies
import { Buffer } from "node:buffer";

// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import {
  CLEAR,
  TEXTURE_SIZE
} from "./support/canvas.ts";
import {
  downloadPng,
  pngFile
} from "./support/files.ts";
import type {
  PixelDrawPanel,
  TextureImportPolicy
} from "../../src/index.ts";

test("Export downloads the texture as a PNG with its pixels", async({ panel, page }) => {
  await panel.canvas.seed({ x: 30, y: 25, color: "#ff8800" });

  const { name, size, pixelAt } = await downloadPng(page, () => panel.exportButton.click());

  expect(name).toBe("texture.png");
  expect(size).toEqual(TEXTURE_SIZE);
  expect(pixelAt({ x: 30, y: 25 })).toEqual([0xff, 0x88, 0, 0xff]);
});

test("Import replaces the texture without a dialog or tabs, unless undecodable", async({ panel }) => {
  const corner = {
    x: TEXTURE_SIZE.x - 1,
    y: TEXTURE_SIZE.y - 1
  };
  await panel.import(await pngFile("fixture.png", TEXTURE_SIZE, [
    { ...corner, color: "#ff8800" }
  ]));

  await panel.canvas.expectPixels([corner.x, corner.y, "#ff8800ff"]);
  await expect(panel.dropStatus).toHaveText("Texture replaced");
  await expect(panel.importDialog.dialog).toBeHidden();
  await expect(panel.textures.strip).toHaveCount(0);
  await expect(panel.busy).toHaveCount(0);

  await panel.import({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a png")
  });
  await expect(panel.dropStatus).toHaveText("Could not decode the image");
  await panel.canvas.expectPixels([corner.x, corner.y, "#ff8800ff"]);
  expect(await panel.canvas.size()).toEqual(TEXTURE_SIZE);
});

test("dropping an image names what the policy does, then keeps the current mode", async({ panel }) => {
  const { canvas, modes } = panel;
  const overlay = panel.root.locator(".texture-drop-overlay");
  const target = { x: 20, y: 20 };
  await modes.select("fill");

  const labels: [TextureImportPolicy, string][] = [
    ["add", "Drop image to add texture"],
    ["ask", "Drop image"],
    ["replace", "Drop image to replace texture"]
  ];
  for (const [policy, label] of labels) {
    await panel.root.evaluate((element: PixelDrawPanel, value) => {
      element.textureImportPolicy = value;
    }, policy);
    await canvas.dragFileOver(target);
    await expect(overlay).toHaveText(label);
  }

  await canvas.drop(target, await pngFile("drop.png", { x: 4, y: 3 }, [
    { x: 3, y: 2, color: "#22aa66" }
  ]));
  await expect.poll(() => canvas.size()).toEqual({ x: 4, y: 3 });
  await canvas.expectPixels([3, 2, "#22aa66ff"], [0, 0, CLEAR]);
  expect(await modes.active()).toBe("fill");
  await expect(overlay).toHaveCount(0);
});
