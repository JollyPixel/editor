// Import Third-party Dependencies
import { expect, type Page } from "@playwright/test";
import { SHADER_KIND } from "@jolly-pixel/asset.script";

// Import Internal Dependencies
import { assetEditor } from "./fixtures.ts";

// CONSTANTS
const kShader = `
import { MeshBasicNodeMaterial } from "three/webgpu";

export default function material() {
  return new MeshBasicNodeMaterial({ color: 0x00ff00 });
}
`;

const kSegmentShader = `
import { DoubleSide, MeshBasicNodeMaterial } from "three/webgpu";
import { uv, vec3 } from "three/tsl";

export default function material() {
  const mesh = new MeshBasicNodeMaterial({ color: 0x00ff00, side: DoubleSide });
  const row = uv().y.mul(287).round();
  const width = row.sub(143.5).abs().lessThan(1).select(1, 0);
  mesh.positionNode = vec3(uv().x.sub(0.5).mul(width), row.sub(143.5).clamp(-1, 1), 0);
  return mesh;
}
`;

const test = assetEditor("Green.tsl.ts", kShader, SHADER_KIND);

test("the shader preview frames the mesh on first load", async({ page }) => {
  await expectGreenCenter(page);
});

const planeTest = assetEditor("Segments.tsl.ts", kSegmentShader, SHADER_KIND);

planeTest("a vertex shader can draw on the interior rows of an upright plane", async({ page }) => {
  await page.locator(".preview-geometry").getByRole("combobox").selectOption({ label: "Plane" });
  const height = page.getByLabel("Height segments");
  await height.fill("287");
  await height.blur();
  await page.getByLabel("Upright").check();
  await expectGreenCenter(page);
});

async function expectGreenCenter(
  page: Page
): Promise<void> {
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
}
