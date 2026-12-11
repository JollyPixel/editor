// Import Internal Dependencies
import {
  test,
  expect,
  type Page
} from "../../fixtures.ts";
import { Dock } from "../../support/dock.ts";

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
