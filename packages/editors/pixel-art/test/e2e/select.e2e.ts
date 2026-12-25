// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import {
  BLACK,
  CLEAR,
  type ExpectedPixel,
  type TexturePoint
} from "./support/canvas.ts";
import { canvasManager } from "./support/canvasManager.ts";
import type { PixelArtPanel } from "./support/panel.ts";

// CONSTANTS
const kRed = "#ff0000ff";

async function readSelection(
  panel: PixelArtPanel
) {
  const manager = await canvasManager(panel.root);

  return manager.evaluate((canvas) => canvas.selectionPresence?.toJSON() ?? null);
}

async function selectRect(
  panel: PixelArtPanel,
  from: TexturePoint,
  to: TexturePoint
): Promise<void> {
  await panel.modes.select("select");
  await panel.canvas.drag([from, to], { steps: 1 });
  await expect.poll(() => readSelection(panel)).not.toBeNull();
}

test("dragging inside a rectangle selection moves its pixels", async({ panel }) => {
  await panel.canvas.seed({ x: 42, y: 2, color: "#000000" });
  await selectRect(panel, { x: 41, y: 1 }, { x: 44, y: 4 });

  await panel.canvas.drag([{ x: 42, y: 2 }, { x: 42, y: 8 }]);

  await panel.canvas.expectPixels([42, 8, BLACK], [42, 2, CLEAR]);
});

test("H, V and R flip and turn the selection", async({ panel, page }) => {
  const cases: [string, TexturePoint, ExpectedPixel[]][] = [
    ["h", { x: 47, y: 16 }, [[46, 16, kRed], [47, 16, BLACK]]],
    ["v", { x: 46, y: 17 }, [[46, 16, CLEAR], [46, 17, BLACK]]],
    ["r", { x: 47, y: 16 }, [[46, 16, CLEAR], [47, 16, BLACK], [47, 17, kRed]]]
  ];

  for (const [key, to, expected] of cases) {
    await panel.canvas.seed(
      { x: 46, y: 16, color: "#000000" },
      { x: 47, y: 16, color: "#ff0000" }
    );
    await selectRect(panel, { x: 46, y: 16 }, to);
    await page.keyboard.press(key);
    await panel.canvas.expectPixels(...expected);
    await panel.modes.select("paint");
  }
});

test("Shape selects a contiguous blob, and the toolbar then deletes only its mask", async({ panel }) => {
  const copy = panel.root.getByRole("button", { name: "Copy selection" });
  const remove = panel.root.getByRole("button", { name: "Delete selection" });
  await panel.canvas.seed(
    { x: 55, y: 1, width: 3, color: "#000000" },
    { x: 55, y: 2, height: 2, color: "#000000" },
    { x: 57, y: 3, color: "#00ffaa" }
  );
  await panel.modes.select("select");
  await panel.modes.pick("select", "Shape");
  await expect(copy).toBeDisabled();
  await expect(remove).toBeDisabled();

  await panel.canvas.click({ x: 56, y: 1 });
  await expect(copy).toBeEnabled();
  await remove.click();

  await panel.canvas.expectPixels([56, 1, CLEAR], [55, 3, CLEAR], [57, 3, "#00ffaaff"]);
});

test("Ctrl+A selects the full texture only when the canvas owns the key", async({
  panel,
  page,
  commands
}) => {
  const { canvas, modes } = panel;
  const center = { x: 42, y: 42 };
  await modes.select("paint");
  await canvas.hover(center);
  await page.keyboard.press("Control+a");
  await expect.poll(() => readSelection(panel)).toBeNull();

  await modes.select("select");
  await page.mouse.move(0, 0);
  await page.keyboard.press("Control+a");
  await expect.poll(() => readSelection(panel)).toBeNull();

  await canvas.hover(center);
  await page.keyboard.press("Control+a");
  await expect.poll(() => readSelection(panel)).toEqual({
    phase: "selected",
    rect: { x: 0, y: 0, width: 80, height: 80 },
    mask: Array(80 * 80).fill(true)
  });

  await modes.select("paint");
  await modes.select("select");
  const typed = "pixelart.keybinds.selectAll";
  await commands.open();
  await commands.prompt.fill(typed);
  await canvas.hover(center);
  await page.keyboard.press("Control+a");
  await expect(commands.prompt).toHaveJSProperty("selectionStart", 0);
  await expect(commands.prompt).toHaveJSProperty("selectionEnd", typed.length);
  await expect.poll(() => readSelection(panel)).toBeNull();
});

test.describe("clipboard", { lock: "clipboard" }, () => {
  test.use({
    permissions: ["clipboard-read", "clipboard-write"]
  });

  test("Ctrl+C then Ctrl+V pastes a copy that moves without its source", async({ panel, page }) => {
    await panel.canvas.seed({ x: 42, y: 16, color: "#000000" });
    await selectRect(panel, { x: 41, y: 15 }, { x: 44, y: 18 });

    await page.keyboard.press("Control+c");
    await expect(panel.root.locator(".clipboard-status")).toContainText("Copied");
    await panel.canvas.hover({ x: 43, y: 17 });
    await page.keyboard.press("Control+v");
    const manager = await canvasManager(panel.root);
    await expect.poll(() => manager.evaluate(({ tools }) => tools.select.isFloating)).toBe(true);
    await panel.canvas.drag([{ x: 42, y: 16 }, { x: 42, y: 21 }]);

    await panel.canvas.expectPixels([42, 21, BLACK], [42, 16, BLACK]);
  });

  test("an external image floats at the pointer in Select mode until deselected", async({ panel, page }) => {
    const colors = ["#ff0080ff", "#0060ffff", "#00d060ff"];
    const row = [47, 48, 49].map((x) => {
      return { x, y: 10 };
    });
    await panel.modes.select("paint");
    await panel.canvas.hover(row[1]);
    await page.evaluate(async(pixels) => {
      const canvas = new OffscreenCanvas(3, 1);
      const context = canvas.getContext("2d");
      if (context === null) {
        throw new Error("The pasted canvas has no 2D context.");
      }
      for (const [x, color] of pixels.entries()) {
        context.fillStyle = color;
        context.fillRect(x, 0, 1, 1);
      }
      const blob = await canvas.convertToBlob({ type: "image/png" });
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob })
      ]);
    }, colors);

    await page.keyboard.press("Control+v");
    await expect.poll(() => panel.modes.active()).toBe("select");
    await expect(panel.modes.button("select")).toHaveAttribute("aria-pressed", "true");
    await expect(panel.canvas.host.locator(
      "svg [data-overlay=selection][visibility=visible]"
    )).toHaveCount(2);
    await expect.poll(() => panel.canvas.renderedPixels(row)).toEqual(colors);
    await panel.canvas.expectPixels([47, 10, CLEAR], [48, 10, CLEAR], [49, 10, CLEAR]);

    await panel.canvas.click(row[1]);
    await panel.canvas.expectPixels([47, 10, colors[0]], [48, 10, colors[1]], [49, 10, colors[2]]);
  });
});
