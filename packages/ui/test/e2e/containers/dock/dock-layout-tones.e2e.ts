// Import Third-party Dependencies
import { measureCenter, dragTo } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect,
  type Page
} from "../../fixtures.ts";
import { openExample } from "../../support/gallery.ts";
import { FloatingWindow } from "../../support/floating.ts";
import {
  Pane,
  PaneGroup
} from "../../support/pane.ts";

// CONSTANTS
const kExample = "scenarios/dock-layout-tones";

function readPaneArea(
  page: Page,
  pane: string
): Promise<string> {
  return new Pane(page, pane).root.evaluate(
    (element) => element.style.getPropertyValue("--jolly-area-tone")
  );
}

test.describe("DockLayout tones", () => {
  test("each column keeps its own tone by default", async({ page }) => {
    await openExample(page, kExample);

    expect(await readPaneArea(page, "general")).toBe("var(--jolly-tone-sky)");
    expect(await readPaneArea(page, "paint")).toBe("var(--jolly-tone-pink)");
    await expect(new Pane(page, "assets").root)
      .not.toHaveAttribute("toned");
  });

  test("share-tone paints both columns with the leading tone", async({ page }) => {
    await openExample(page, kExample, {
      options: { shareTone: true }
    });

    await expect.poll(() => readPaneArea(page, "paint"))
      .toBe("var(--jolly-tone-sky)");
    await expect.poll(() => readPaneArea(page, "assets"))
      .toBe("var(--jolly-tone-violet)");

    await new PaneGroup(page).tab("Blocks").click();

    await expect.poll(() => readPaneArea(page, "paint"))
      .toBe("var(--jolly-tone-amber)");
    await expect.poll(() => readPaneArea(page, "general"))
      .toBe("var(--jolly-tone-amber)");
  });

  test("a pane dragged out of a sharing dock returns to its own tone", async({ page }) => {
    await openExample(page, kExample, {
      options: { shareTone: true }
    });
    await expect.poll(() => readPaneArea(page, "paint"))
      .toBe("var(--jolly-tone-sky)");

    await dragTo(
      page,
      new Pane(page, "paint").header.first(),
      await measureCenter(page.locator(".dock-layout-viewport"))
    );

    await expect(new FloatingWindow(page, "paint").root)
      .toHaveCount(1);
    await expect.poll(() => readPaneArea(page, "paint"))
      .toBe("var(--jolly-tone-pink)");
  });
});
