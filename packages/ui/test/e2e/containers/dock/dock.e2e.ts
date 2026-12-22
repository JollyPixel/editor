// Import Third-party Dependencies
import {
  measureBox,
  dragTo,
  measureWidth
} from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect
} from "../../fixtures.ts";
import { openExample } from "../../support/gallery.ts";
import { readStyle } from "../../support/styles.ts";
import { Dock } from "../../support/dock.ts";
import { FloatingWindow } from "../../support/floating.ts";
import { Pane } from "../../support/pane.ts";

test.describe("Dock", () => {
  test.use({
    example: "containers/dock"
  });

  test("keyboard resizing and both collapse inputs share the handle", async({ page }) => {
    const { root: dock, resizeHandle: handle } = new Dock(page);
    const initial = await measureWidth(dock);

    await handle.focus();
    await handle.press("ArrowLeft");
    await expect.poll(() => measureWidth(dock)).toBe(initial + 8);

    await handle.dblclick();
    await expect(dock).toHaveAttribute("collapsed");
    await handle.press("Enter");
    await expect(dock).not.toHaveAttribute("collapsed");
  });
});

test.describe("Placement", () => {
  test("docks fill the stage and hold locked panes over a stacked window", async({ page }) => {
    await openExample(page, "scenarios/dock-resize");

    expect(await readStyle(new FloatingWindow(page).root, "z-index"))
      .not.toBe("auto");

    const stage = await measureBox(page.locator(".placement-stage"));
    for (const side of ["left", "right"]) {
      const pane = new Pane(page, side);
      const dock = await measureBox(new Dock(page, { side }).root);

      expect(dock.height).toBe(stage.height - 2);
      await expect(pane.root).toHaveAttribute("locked");
      await expect(pane.root).not.toHaveAttribute("movable");
      await expect(pane.grip).toHaveCount(0);
    }
    await expect(new Pane(page, "floating").root)
      .toHaveAttribute("movable");

    const viewport = await measureBox(page.locator(".placement-viewport"));
    await dragTo(page, new Pane(page, "left").header, {
      x: viewport.x + (viewport.width / 2),
      y: viewport.y + 200
    });
    await expect(new FloatingWindow(page).root).toHaveCount(1);
    await expect(new Dock(page, { side: "left" }).pane("left").root).toHaveCount(1);
  });

  test("the floating pane docks into either side and comes back out", async({ page }) => {
    await openExample(page, "scenarios/dock-resize");

    await expect(page.locator(".placement-stage jolly-dock-layout")).toHaveCount(1);
    const header = new Pane(page, "floating").header;
    const viewport = await measureBox(page.locator(".placement-viewport"));

    for (const side of ["left", "right"]) {
      const dock = new Dock(page, { side });
      const box = await measureBox(dock.root);
      await dragTo(page, header, {
        x: box.x + (box.width / 2),
        y: box.y + box.height - 60
      });
      await expect(dock.pane("floating").root).toHaveCount(1);
      await expect(new FloatingWindow(page).root).toHaveCount(0);

      await dragTo(page, header, {
        x: viewport.x + (viewport.width / 2),
        y: viewport.y + 160
      });
      await expect(new FloatingWindow(page, "floating").root).toHaveCount(1);
    }
  });
});
