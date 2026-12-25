// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import {
  BLACK,
  CLEAR
} from "./support/canvas.ts";

test("each mouse button paints a stroke in its color, as wide as the size slider", async({ panel }) => {
  const { canvas, colors, modes } = panel;
  await modes.select("paint");
  await colors.foreground.click();
  await colors.popoverPicker.commit("#ff00ff");
  await colors.assign("secondary", "#0000ff");

  await canvas.drag([{ x: 2, y: 20 }, { x: 2, y: 22 }]);
  await canvas.drag([{ x: 11, y: 20 }, { x: 11, y: 22 }], { button: "right" });
  await modes.resizeBrush(4);
  await canvas.click({ x: 26, y: 26 });

  await canvas.expectPixels(
    [2, 20, "#ff00ffff"],
    [2, 21, "#ff00ffff"],
    [2, 22, "#ff00ffff"],
    [3, 20, CLEAR],
    [11, 20, "#0000ffff"],
    [11, 22, "#0000ffff"],
    [12, 20, CLEAR],
    [24, 24, "#ff00ffff"],
    [27, 27, "#ff00ffff"],
    [23, 23, CLEAR],
    [28, 28, CLEAR]
  );
});

test("both mouse buttons erase to transparency, as wide as the size slider", async({ panel }) => {
  const { canvas, modes } = panel;
  await canvas.seed({ x: 0, y: 0, width: 20, height: 20, color: "#000000" });
  await modes.select("erase");

  await canvas.drag([{ x: 2, y: 2 }, { x: 2, y: 4 }]);
  await canvas.click({ x: 6, y: 6 }, "right");
  await modes.resizeBrush(4);
  await canvas.click({ x: 12, y: 12 });

  await canvas.expectPixels(
    [2, 2, CLEAR],
    [2, 4, CLEAR],
    [3, 2, BLACK],
    [6, 6, CLEAR],
    [10, 10, CLEAR],
    [13, 13, CLEAR],
    [9, 9, BLACK],
    [14, 14, BLACK]
  );
});

test("Shift-click draws a straight line from the hovered point", async({ panel, page }) => {
  await panel.modes.select("paint");
  await panel.canvas.hover({ x: 2, y: 10 });
  await page.keyboard.down("Shift");
  await panel.canvas.click({ x: 8, y: 10 });
  await page.keyboard.up("Shift");

  await panel.canvas.expectPixels([2, 10, BLACK], [5, 10, BLACK], [8, 10, BLACK], [9, 10, CLEAR]);
});

test("Ctrl+wheel adjusts the brush size and its overlay label", async({ panel, page }) => {
  await panel.modes.select("paint");
  const before = Number(await panel.modes.brushSize.inputValue());

  await panel.canvas.hover({ x: 40, y: 40 });
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");

  await expect(panel.modes.brushSize).toHaveValue(String(before + 1));
  await expect(panel.root.getByText(`${before + 1}px`)).toBeVisible();
});
