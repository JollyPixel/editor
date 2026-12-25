// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import { canvasManager } from "./support/canvasManager.ts";

test("Move mode pans with a left drag, and the wheel zooms out", async({ panel, page }) => {
  const manager = await canvasManager(panel.root);
  function readView() {
    return manager.evaluate(({ viewport }) => {
      return {
        x: viewport.camera.x,
        y: viewport.camera.y,
        zoom: viewport.zoom.value
      };
    });
  }
  await panel.modes.select("move");
  const before = await readView();
  const anchor = await panel.canvas.screenPoint({ x: 40, y: 40 });

  await page.mouse.move(anchor.x, anchor.y);
  await page.mouse.down();
  await page.mouse.move(anchor.x + 40, anchor.y + 20, { steps: 8 });
  await page.mouse.up();
  const after = await readView();
  expect(after.x - before.x).toBeCloseTo(40, 0);
  expect(after.y - before.y).toBeCloseTo(20, 0);
  expect(after.zoom).toBe(before.zoom);

  await page.mouse.wheel(0, 500);
  await expect.poll(async() => (await readView()).zoom).toBeLessThan(before.zoom);
});
