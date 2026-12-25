// Import Third-party Dependencies
import {
  measureBox,
  measureBoxes,
  measureCenter,
  measureWidth
} from "@jolly-pixel/e2e";

// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import type { PixelArtPanel } from "./support/panel.ts";

// CONSTANTS
const kPickerSettings = {
  name: "Picker settings"
};
const kRed = "#e63946";

async function dock(
  { colors }: PixelArtPanel
): Promise<void> {
  await colors.dockToggle.click();
  await expect(colors.grid).toBeVisible();
}

async function pressPickerArea(
  { colors, page }: PixelArtPanel
): Promise<void> {
  const center = await measureCenter(colors.popoverPicker.area);
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await expect.poll(() => colors.brush()).not.toMatchObject({ primary: kRed });
}

test("the docked palette lays ten slots out in two columns beside the picker", async({ panel }) => {
  const { colors } = panel;
  await dock(panel);
  const { root } = colors.dockedPicker;
  const settings = root.getByRole("button", kPickerSettings);
  const width = await measureWidth(root);
  await settings.click();
  await expect(root.getByRole("dialog", kPickerSettings)).toBeVisible();
  expect(await measureWidth(root)).toBe(width);
  await settings.press("Escape");
  await expect(root.getByRole("dialog", kPickerSettings)).toBeHidden();

  await colors.slot(4).click();
  await expect(colors.slot(4)).toHaveCSS("outline-width", "0px");
  await expect(colors.slot(4)).toHaveCSS("border-top-width", "2px");

  const slots = await measureBoxes(colors.grid.locator(".grid button"));
  expect(slots).toHaveLength(10);
  const [first, second, third, fourth] = slots;
  expect(second.y).toBe(first.y);
  expect(second.x).toBeGreaterThan(first.x);
  expect(third.x).toBe(first.x);
  expect(third.y).toBeGreaterThan(first.y);

  const area = await measureBox(colors.dock);
  const picker = await measureBox(root);
  const palette = await measureBox(colors.dock.locator(".palette"));
  const strips = await measureBox(colors.dock.locator(".strips"));
  expect(slots[9].y + slots[9].height).toBeLessThanOrEqual(area.y + area.height);
  expect(fourth.x + fourth.width).toBeLessThan(picker.x);
  expect(strips.x).toBeGreaterThan(picker.x + picker.width);
  const center = (palette.x + strips.x + strips.width) / 2;
  expect(Math.abs(center - (area.x + (area.width / 2)))).toBeLessThan(1);
});

test("a slot edit reaches the brush, a peer and the stored palette", async({
  panel,
  peerPanel,
  page
}) => {
  const { colors } = panel;
  await dock(panel);
  await dock(peerPanel);
  await colors.slot(4).click();
  await expect(colors.slot(4)).toHaveAttribute("aria-pressed", "true");
  await expect(colors.popoverDialog).toBeHidden();
  await colors.expectBrush(kRed);

  await colors.slot(4).dblclick();
  await expect(colors.slotDialog).toBeVisible();
  await expect(colors.slotDialog).toHaveCSS("background-color", /^rgb[(]/);
  await colors.popoverPicker.commit("#12345680");
  const color = { r: 18, g: 52, b: 86, a: 128 };
  await expect.poll(() => colors.paletteColor(4)).toEqual(color);
  await expect.poll(() => peerPanel.colors.paletteColor(4)).toEqual(color);
  await expect(peerPanel.colors.slot(4)).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(colors.slotDialog).toBeHidden();

  await panel.reload();
  await expect.poll(() => colors.paletteColor(4)).toEqual(color);
  await colors.slot(4).click();
  await colors.expectBrush("#123456");
});

test("a shift click range ramps from the toolbar and dragging a slot moves it", async({ panel }) => {
  const { colors } = panel;
  await dock(panel);
  const red = await colors.paletteColor(4);
  await colors.slot(1).click();
  await colors.slot(3).click({ modifiers: ["Shift"] });
  await colors.paletteTool("Ramp between the ends of the selected range").click();
  await expect.poll(async() => (await colors.paletteColor(2)).r).toBeLessThan(128);
  const { r, g, b } = await colors.paletteColor(2);
  expect(r).toBeGreaterThan(0);
  expect([g, b]).toEqual([r, r]);

  await colors.slot(4).click();
  await colors.slot(4).dragTo(colors.slot(10));
  await expect.poll(() => colors.paletteColor(10)).toEqual(red);
  await panel.undoButton.click();
  await expect.poll(() => colors.paletteColor(4)).toEqual(red);
});

test("Pick color changes the brush once and leaves the selected slot alone", async({ panel }) => {
  const { canvas, colors, modes } = panel;
  await canvas.seed({ x: 5, y: 30, color: "#3355ff" });
  await modes.select("paint");
  await modes.pick("paint", "Pick color");
  await canvas.click({ x: 5, y: 30 });
  await colors.expectBrush("#3355ff", "#ffffff");
  await canvas.click({ x: 15, y: 32 });
  await canvas.expectPixels([5, 30, "#3355ffff"], [15, 32, "#3355ffff"]);

  await dock(panel);
  const before = await colors.paletteColor(6);
  await colors.slot(6).click();
  await modes.pick("paint", "Pick color");
  await canvas.click({ x: 5, y: 30 });
  await colors.expectBrush("#3355ff");
  expect(await colors.paletteColor(6)).toEqual(before);
});

test("F2 edits a palette slot and dismissing a picker cancels an uncommitted draft", async({
  panel,
  page
}) => {
  const { colors } = panel;
  await dock(panel);
  await colors.slot(4).focus();
  await colors.slot(4).press("Enter");
  await colors.slot(4).press("F2");
  await expect(colors.popoverDialog).toBeVisible();
  const before = await colors.paletteColor(4);

  await pressPickerArea(panel);
  expect(await colors.paletteColor(4)).toEqual(before);
  await page.keyboard.press("Escape");
  await page.mouse.up();

  await expect(colors.popoverDialog).toBeHidden();
  expect(await colors.paletteColor(4)).toEqual(before);
  await colors.expectBrush(kRed);
});

test("a peer edit preserves a local picker draft until it is dismissed", async({
  panel,
  peerPanel,
  page
}) => {
  const { colors } = panel;
  await dock(panel);
  await dock(peerPanel);
  await colors.slot(4).dblclick();
  await pressPickerArea(panel);
  const draft = await colors.brush();

  await peerPanel.colors.slot(4).click();
  await peerPanel.colors.dockedPicker.commit("#0c223880");
  await expect.poll(() => colors.paletteColor(4)).toEqual({ r: 12, g: 34, b: 56, a: 128 });
  expect(await colors.brush()).toEqual(draft);

  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(colors.popoverDialog).toBeHidden();
  await colors.expectBrush("#0c2238");
});

test("foreground, background and palette slots reuse one popover picker", async({
  panel,
  page
}) => {
  const { colors } = panel;
  const picker = colors.popoverPicker;
  const handle = await picker.root.elementHandle();
  await colors.foreground.click();
  await expect(colors.popoverDialog).toBeVisible();
  await expect(picker.root.getByRole("button", kPickerSettings)).toHaveCount(0);
  await picker.commit("#112233");
  await colors.background.click();
  await expect(colors.popoverDialog).toBeVisible();
  await picker.commit("#445566");
  await colors.expectBrush("#112233", "#445566");
  await page.keyboard.press("Escape");
  await expect(colors.popoverDialog).toBeHidden();
  await colors.swap.click();
  await colors.expectBrush("#445566", "#112233");

  await dock(panel);
  await colors.slot(10).dblclick();
  await expect(colors.slotDialog).toBeVisible();
  await expect(picker.root).toHaveCount(1);
  expect(await handle?.evaluate((element) => element.isConnected)).toBe(true);
  await picker.commit("#778899");
  await expect.poll(() => colors.paletteColor(10)).toEqual({ r: 119, g: 136, b: 153, a: 255 });
});

test("clicking outside the canvas deselects the slot and keeps the working color", async({ panel }) => {
  const { colors } = panel;
  await panel.modes.select("paint");
  await dock(panel);
  await colors.slot(4).click();
  await expect(panel.undoButton).toBeDisabled();
  await panel.canvas.click({ x: 12, y: 28 });
  await expect(colors.slot(4)).toHaveAttribute("aria-pressed", "true");

  await panel.modes.select("paint");
  await expect(colors.slot(4)).toHaveAttribute("aria-pressed", "false");
  await colors.expectBrush(kRed);
});
