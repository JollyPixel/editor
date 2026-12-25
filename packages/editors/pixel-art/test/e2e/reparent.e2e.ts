// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import type { PixelDrawPanel } from "../../src/index.ts";

test("the rail, toolbars and dialogs keep working after a DOM move", async({ panel, page }) => {
  await panel.root.evaluate((element: PixelDrawPanel) => {
    const next = element.nextSibling;
    const parent = element.parentNode;
    element.remove();
    parent?.insertBefore(element, next);

    return element.updateComplete;
  });

  await panel.modes.select("uv");
  await expect.poll(() => panel.modes.active()).toBe("uv");
  await panel.viewOptions.apply({ all: true });
  await panel.viewOptions.expectState({ all: true });
  await panel.clearButton.click();
  await expect(
    page.getByRole("alertdialog", { name: "Clear texture" })
  ).toBeVisible();
});
