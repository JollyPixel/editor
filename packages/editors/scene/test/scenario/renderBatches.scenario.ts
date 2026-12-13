// Import Third-party Dependencies
import { expect, test } from "@playwright/test";

// Import Internal Dependencies
import { resolveEditor } from "./support/scene.ts";
import { ScenePage } from "./support/ScenePage.ts";

test.use({ headless: true, video: "off" });

test("the viewport reports fewer draws for batched meshes", async({ page }) => {
  await new ScenePage(page).openOffline();
  const editor = await resolveEditor(page);
  const folder = await editor.evaluate(({ editing }) => {
    const { document } = editing;
    const parentId = document.addFolder({ name: "Reeds" });
    if (parentId === null) {
      throw new Error("The scene refused the Reeds folder.");
    }
    for (let index = 0; index < 64; index++) {
      document.addActor({
        name: `Reed ${index}`,
        parentId,
        transform: {
          position: { x: (index % 8 - 3.5) * 0.4, y: 0, z: (Math.floor(index / 8) - 3.5) * 0.4 },
          scale: { x: 0.3, y: 0.3, z: 0.3 }
        },
        components: [{ id: `mesh-${index}`, type: "Mesh", data: {}, assets: {} }]
      });
    }

    return parentId;
  });
  function calls(): Promise<number> {
    return editor.evaluate(({ editing }) => editing.live.drawCalls ?? 0);
  }

  await expect.poll(calls).toBeGreaterThanOrEqual(64);
  const before = await calls();
  await editor.evaluate(({ editing }, id) => {
    editing.document.changeRender(id, { batch: true });
  }, folder);
  await expect.poll(() => editor.evaluate(({ editing }) => editing.live.batchCount)).toBe(1);
  await expect.poll(calls).toBeLessThan(before - 30);
  await page.getByRole("button", { name: "Profiler", exact: true }).click();
  await page.getByRole("tab", { name: "Draws", exact: true }).click();
  const drawCalls = page.locator("jolly-scene-rendering [data-figure=\"calls\"]");
  await expect.poll(async() => await drawCalls.getAttribute("value") === String(await calls())).toBe(true);
});
