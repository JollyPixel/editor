// Import Internal Dependencies
import {
  test,
  expect,
  playground
} from "./fixtures.ts";

test.use({ editor: playground({ runtime: true }) });

test("hovering the canvas suspends the 3D preview keyboard", async({ panel, page }) => {
  function keyboardSuspended() {
    return page.evaluate(
      () => window.pixelArtEditor?.preview?.editorRuntime.runtime.world.input.keyboard.suspended
    );
  }
  await page.mouse.move(0, 0);

  await panel.canvas.host.hover();
  await expect.poll(keyboardSuspended).toBe(true);

  await page.mouse.move(0, 0);
  await expect.poll(keyboardSuspended).toBe(false);
});
