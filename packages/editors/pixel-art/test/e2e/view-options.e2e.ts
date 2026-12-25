// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";

test("view options stay in the top row for every tool", async({ panel }) => {
  const trigger = panel.topRow.getByRole("button", { name: "View options" });
  for (const mode of ["paint", "erase", "move", "fill", "select", "uv"] as const) {
    await panel.modes.select(mode);
    await expect(trigger).toBeVisible();
  }
  await expect(panel.viewOptions.trigger).toHaveCount(1);
});

test("the popover opens after a hover delay and stays while hovered or focused", async({ panel, page }) => {
  const { trigger, menu, labels } = panel.viewOptions;
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  async function expectAfter(
    delay: number,
    visible: boolean
  ): Promise<void> {
    await page.clock.runFor(delay);
    await expect(menu).toBeVisible({ visible });
  }

  await trigger.hover();
  await expectAfter(199, false);
  await page.mouse.move(0, 0);
  await expectAfter(201, false);

  await trigger.hover();
  await expectAfter(200, true);
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(trigger).not.toBeFocused();
  const button = await measureBox(trigger);
  expect((await measureBox(menu)).y).toBeGreaterThanOrEqual(button.y + button.height);

  await menu.hover();
  await expectAfter(201, true);
  await page.mouse.move(0, 0);
  await expectAfter(199, true);
  await trigger.hover();
  await expectAfter(201, true);
  await menu.hover();
  await page.mouse.move(0, 0);
  await expectAfter(200, false);

  await trigger.focus();
  await trigger.press("Enter");
  await labels.focus();
  await menu.hover();
  await page.mouse.move(0, 0);
  await expectAfter(201, true);
  await labels.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.hover();
  await expectAfter(200, true);
  await labels.check();
  await page.mouse.move(0, 0);
  await expectAfter(199, true);
  await expectAfter(1, false);
});

test("visibility popovers animate quickly and respect reduced motion", async({ panel, page }) => {
  const menu = panel.root.locator("[part=view-options-menu]");
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    const { opacity, durations } = await menu.evaluate((element: HTMLElement) => {
      getComputedStyle(element).getPropertyValue("opacity");
      element.showPopover();

      return {
        opacity: Number(getComputedStyle(element).opacity),
        durations: element.getAnimations().map(
          (animation) => Number(animation.effect?.getTiming().duration)
        )
      };
    });
    if (reducedMotion === "reduce") {
      expect(opacity).toBe(1);
      expect(durations).toEqual([]);
    }
    else {
      expect(opacity).toBeLessThan(1);
      expect(durations.length).toBeGreaterThan(0);
      expect(Math.max(...durations)).toBeLessThanOrEqual(150);
    }
    await expect(menu).toHaveCSS("opacity", "1");
    await menu.evaluate((element: HTMLElement) => element.hidePopover());
    await expect(menu).toBeHidden();
  }
});
