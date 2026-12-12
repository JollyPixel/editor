// Import Third-party Dependencies
import { measureBox, dragTo } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect,
  type Page
} from "../../fixtures.ts";
import { Dock } from "../../support/dock.ts";
import { Pane } from "../../support/pane.ts";

function readEdges(
  page: Page
): Promise<string[]> {
  return page.locator(".dock-layout-viewport").evaluate((element) => {
    const style = getComputedStyle(element);

    return [
      style.getPropertyValue("--jolly-edge-start").trim(),
      style.getPropertyValue("--jolly-edge-end").trim()
    ];
  });
}

function readFieldInsets(
  page: Page,
  key: string
): Promise<string[]> {
  return new Pane(page, key).root.evaluate((element) => {
    const style = getComputedStyle(element);
    const space = style.getPropertyValue("--jolly-space-1").trim();

    return ["--jolly-field-inset-start", "--jolly-field-inset-end", "--jolly-field-label-gap"].map((name) => {
      const inset = style.getPropertyValue(name).trim();

      return inset === space ? "space" : inset;
    });
  });
}

test.describe("DockLayout edges", () => {
  test.use({
    example: "scenarios/dock-layout"
  });

  test("an expanded docked side zeroes its edge, collapsed or overlay leaves it unset", async({ page }) => {
    await expect.poll(() => readEdges(page)).toEqual(["0px", ""]);

    await new Dock(page, "left").resizeHandle.dblclick();

    await expect.poll(() => readEdges(page)).toEqual(["", ""]);
  });
});

test.describe("DockLayout field insets", () => {
  test.use({
    example: "scenarios/dock-layout-double"
  });

  test("a right dock mirrors the field insets of a left dock", async({ page }) => {
    await expect.poll(() => readFieldInsets(page, "inspector")).toEqual(["0px", "space", "0px"]);
    await expect.poll(() => readFieldInsets(page, "layers")).toEqual(["", "0px", ""]);
  });

  test("both columns of a split right dock start flush toward the handle", async({ page }) => {
    const right = new Dock(page, "right");
    const box = await measureBox(right.root);
    await dragTo(page, new Pane(page, "assets").header, {
      x: box.x - 16,
      y: box.y + (box.height / 2)
    });
    await expect(right.root).toHaveAttribute("split");

    await expect.poll(() => readFieldInsets(page, "inspector")).toEqual(["0px", "space", "0px"]);
    await expect.poll(() => readFieldInsets(page, "assets")).toEqual(["0px", "space", "0px"]);
  });

  test("a framed page lets fields in a right dock end flush", async({ page }) => {
    await page.addStyleTag({ content: ":root { --jolly-edge-end: 0px; }" });

    await expect.poll(() => readFieldInsets(page, "inspector")).toEqual(["0px", "0px", "0px"]);
  });
});
