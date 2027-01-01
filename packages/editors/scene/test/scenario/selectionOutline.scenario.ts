// Import Third-party Dependencies
import {
  expect,
  test,
  type Page
} from "@playwright/test";

// Import Internal Dependencies
import { actorPoint, resolveEditor } from "./support/scene.ts";
import { ScenePage } from "./support/ScenePage.ts";

test.use({ headless: true, video: "off" });

async function goldEdges(
  page: Page
): Promise<number> {
  const center = await actorPoint(page, "Model");
  const png = await page.screenshot({
    clip: {
      x: Math.round(center.x) - 200,
      y: Math.round(center.y) + 12,
      width: 400,
      height: 1
    },
    scale: "css"
  });

  return page.evaluate(async(base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const context = new OffscreenCanvas(bitmap.width, 1).getContext("2d");
    if (context === null) {
      throw new Error("No 2D context to read the screenshot.");
    }
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, 1);
    let edges = 0;
    let previous = false;
    for (let index = 0; index < data.length; index += 4) {
      const gold = data[index] > 200 && data[index + 1] > 145 && data[index + 2] < 145;
      if (gold && !previous) {
        edges++;
      }
      previous = gold;
    }

    return edges;
  }, png.toString("base64"));
}

test("a combined model has only an outer selection ring", async({ page }) => {
  await new ScenePage(page).openOffline();
  const editor = await resolveEditor(page);
  const ownerId = await editor.evaluate(({ editing }) => {
    const { document, selection } = editing;
    const parentId = document.addActor({
      name: "Model",
      components: [{
        id: "body",
        type: "RigidBody",
        data: { colliders: [{ shape: { type: "box" } }] },
        assets: {}
      }]
    });
    if (parentId === null) {
      throw new Error("The scene refused the model.");
    }
    for (const x of [-0.5, 0.5]) {
      document.addActor({
        name: "Block",
        parentId,
        transform: {
          position: { x, y: 0, z: 0 },
          scale: { x: 2, y: 2, z: 2 }
        },
        components: [{ id: "mesh" + x, type: "Mesh", data: {}, assets: {} }]
      });
    }
    selection.select([parentId]);

    return parentId;
  });

  await expect.poll(() => goldEdges(page)).toBe(2);
  await editor.evaluate(({ editing }, id) => {
    editing.selection.focus({ ownerId: id, componentId: "body" });
  }, ownerId);
  await expect.poll(() => goldEdges(page)).toBe(0);
  const colliders = page.getByRole("button", { name: "Colliders", exact: true });
  await colliders.click();
  await expect.poll(() => goldEdges(page)).toBe(2);
  await colliders.click();
  await expect.poll(() => goldEdges(page)).toBe(0);
  await editor.evaluate(({ editing }) => editing.selection.blur());
  await expect.poll(() => goldEdges(page)).toBe(2);

  await page.keyboard.down("h");
  await expect.poll(() => goldEdges(page)).toBe(0);
  await page.keyboard.up("h");
  await expect.poll(() => goldEdges(page)).toBe(2);

  await page.getByRole("button", { name: "Selection highlights", exact: true }).click();
  await expect.poll(() => goldEdges(page)).toBe(0);
});
