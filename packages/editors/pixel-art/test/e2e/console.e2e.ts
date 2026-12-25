// Import Internal Dependencies
import {
  test,
  expect,
  playground
} from "./fixtures.ts";
import type { PixelArtPanel } from "./support/panel.ts";

function readStyle(
  panel: PixelArtPanel,
  property: string
): Promise<string> {
  return panel.root.evaluate((element, name) => {
    element.style.setProperty("color", "var(--color-bg-surface)");
    const value = getComputedStyle(element).getPropertyValue(name).trim();
    element.style.removeProperty("color");

    return value;
  }, property);
}

async function surfaceBrightness(
  panel: PixelArtPanel
): Promise<number> {
  const channels = (await readStyle(panel, "color")).match(/\d+/g) ?? [];
  expect(channels.length).toBeGreaterThanOrEqual(3);

  return channels.slice(0, 3).reduce((sum, channel) => sum + Number(channel), 0);
}

test("the theme variable switches the panel between auto, dark and light", async({
  panel,
  page,
  commands
}) => {
  await expect(panel.root).toHaveJSProperty("theme", "auto");
  await expect(panel.root).not.toHaveAttribute("theme");

  const brightness: number[] = [];
  for (const theme of ["dark", "light"]) {
    await commands.submit(`theme ${theme}`);
    await expect(panel.root).toHaveAttribute("theme", theme);
    await expect(page.locator("html")).toHaveAttribute("data-resolved-theme", theme);
    brightness.push(await surfaceBrightness(panel));
  }
  expect(brightness[1]).toBeGreaterThan(brightness[0]);

  await commands.submit("theme auto");
  await expect(panel.root).not.toHaveAttribute("theme");
  await expect(panel.root).toHaveJSProperty("theme", "auto");
});

test("the density variable resizes the panel rows", async({ panel, commands }) => {
  expect(await readStyle(panel, "--jolly-row-height")).toBe("20px");

  for (const [density, height] of [["compact", "16px"], ["comfortable", "26px"]]) {
    await commands.submit(`density ${density}`);
    await expect(panel.root).toHaveAttribute("density", density);
    await expect.poll(() => readStyle(panel, "--jolly-row-height")).toBe(height);
  }
});

test.describe("3D preview", () => {
  test.use({ editor: playground({ runtime: true }) });

  test("pixelart.preview.rotate stops the spin across a reload", async({ panel, page, commands }) => {
    function rotating() {
      return page.evaluate(() => window.pixelArtEditor?.preview?.scene.rotating);
    }
    expect(await rotating()).toBe(true);

    await commands.submit("pixelart.preview.rotate false");
    await expect.poll(rotating).toBe(false);

    await panel.reload();
    expect(await rotating()).toBe(false);
  });
});
