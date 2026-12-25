// Import Third-party Dependencies
import { measureHeight } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import type { PixelDrawPanel } from "../../src/index.ts";

test("a docked picker stays hidden and folded until the panel is ready", async({ page, panel }) => {
  await panel.root.evaluate(async() => {
    const unready = document.createElement("pixel-draw-panel");
    unready.id = "unready";
    unready.colorDocked = true;
    document.body.append(unready);
    await unready.updateComplete;
  });

  await expect(page.locator("#unready color-dock")).toBeHidden();
  expect(await measureHeight(page.locator("#unready .dock-slot"))).toBe(0);
});

test("docking shrinks the stage and folds the swatches until undocked", async({ panel }) => {
  const { colors, canvas } = panel;
  await colors.assign("primary", "#123456");
  await colors.assign("secondary", "#abcdef");
  const events = await panel.root.evaluateHandle((element: PixelDrawPanel) => {
    const collected: boolean[] = [];
    element.addEventListener("color-docked-change", (event) => {
      collected.push(event.detail);
    });

    return collected;
  });
  const undocked = await measureHeight(canvas.stage);

  await colors.toggleDock();
  await expect(colors.dock).toBeVisible();
  await expect(colors.dockToggle).toHaveAttribute("aria-pressed", "true");
  await expect(colors.foreground).toBeVisible();
  await expect(colors.foreground).toHaveCSS("opacity", "1");
  for (const button of [colors.foreground, colors.background, colors.swap]) {
    await expect(button).toBeDisabled();
  }
  await expect(colors.backgroundSwatch).toBeHidden();
  await expect(colors.swap).toBeHidden();
  await colors.expectBrush("#123456");
  await expect.poll(() => measureHeight(canvas.stage)).toBeLessThanOrEqual(undocked - 140);

  await colors.toggleDock();
  await expect(colors.dock).toBeHidden();
  await expect(colors.dock).toHaveJSProperty("inert", true);
  await expect(colors.background).toBeEnabled();
  await colors.expectBrush("#123456", "#abcdef");
  await expect.poll(() => measureHeight(canvas.stage)).toBe(undocked);
  expect(await events.jsonValue()).toEqual([true, false]);
});
