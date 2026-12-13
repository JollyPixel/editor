// Import Third-party Dependencies
import { expect } from "@playwright/test";
import { e2eFolder, editorFixture } from "@jolly-pixel/e2e/editor";
import { SHADER_KIND } from "@jolly-pixel/asset.script";

// CONSTANTS
const kShader = `
import { MeshBasicNodeMaterial } from "three/webgpu";

export default function material() {
  return new MeshBasicNodeMaterial({ color: 0x00ff00 });
}
`;

const test = editorFixture({
  async create(catalog) {
    const id = await catalog.create(
      `${e2eFolder()}/Green.tsl.ts`,
      new TextEncoder().encode(kShader),
      { kind: SHADER_KIND }
    );

    return { id };
  }
});

test("the shader preview frames the mesh on first load", async({ page }) => {
  const canvas = page.locator("#shader-preview canvas");
  await expect(canvas).toBeVisible();
  await expect.poll(async() => {
    const screenshot = await canvas.screenshot();

    return page.evaluate(async(data) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)]));
      const sample = new OffscreenCanvas(1, 1).getContext("2d");
      if (sample === null) {
        throw new Error("The sampling canvas has no 2D context.");
      }
      sample.drawImage(bitmap, bitmap.width / 2, bitmap.height / 2, 1, 1, 0, 0, 1, 1);
      bitmap.close();
      const [red, green, blue] = sample.getImageData(0, 0, 1, 1).data;

      return green - Math.max(red, blue);
    }, Array.from(screenshot));
  }).toBeGreaterThan(80);
});
