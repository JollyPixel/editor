// Import Internal Dependencies
import { test } from "./fixtures.ts";
import {
  BLACK,
  CLEAR
} from "./support/canvas.ts";

test("an undo rebound from the console still works after a reload", async({ panel, page, commands }) => {
  await commands.submit("pixelart.keybinds.undo \"Mod+u\"");
  await commands.close();
  await panel.reload();

  await panel.modes.select("paint");
  await panel.canvas.click({ x: 65, y: 2 });
  await panel.canvas.expectPixels([65, 2, BLACK]);

  await page.keyboard.press("Control+z");
  await panel.canvas.expectPixels([65, 2, BLACK]);
  await page.keyboard.press("Control+u");
  await panel.canvas.expectPixels([65, 2, CLEAR]);
  await page.keyboard.press("Control+y");
  await panel.canvas.expectPixels([65, 2, BLACK]);
});
