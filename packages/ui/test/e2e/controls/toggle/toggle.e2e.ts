// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect
} from "../../fixtures.ts";
import { fieldRow as row } from "../../support/gallery.ts";
import {
  fieldChanges,
  recordFieldChanges
} from "../../support/events.ts";
import { readStyle } from "../../support/styles.ts";

test.describe("toggle", () => {
  test.use({
    example: "controls/toggle"
  });

  test.beforeEach(async({ page }) => {
    await recordFieldChanges(page);
  });

  test("the icon and label sit inside the box and the label names the switch", async({ page }) => {
    const field = row(page, "jolly-toggle", "default");
    await field.evaluate((element) => {
      element.setAttribute("icon", "info");
    });
    await expect(field.locator(".lead > jolly-icon")).toHaveAttribute("name", "info");
    const [box, text, knob] = await Promise.all([
      measureBox(field.locator(".toggle")),
      measureBox(field.locator(".text")),
      measureBox(field.locator(".switch"))
    ]);

    await expect(field).toHaveAttribute("unlabeled", "");
    await expect(field.locator(".label")).toHaveCount(0);
    await expect(field.locator(".text")).toHaveText("Cast shadows");
    await expect(field.getByRole("checkbox", { name: "Cast shadows" }))
      .toHaveCount(1);
    expect(text.x).toBeGreaterThan(box.x);
    expect(knob.x + knob.width).toBeLessThanOrEqual(box.x + box.width);
    expect(knob.x).toBeGreaterThan(text.x);
  });

  test("clicking the label or the switch toggles the value", async({ page }) => {
    const field = row(page, "jolly-toggle", "default");
    const input = field.getByRole("checkbox");

    await field.locator(".text").click();
    await expect(input).toBeChecked();
    await field.locator(".switch").click();
    await expect(input).not.toBeChecked();
    await input.focus();
    await page.keyboard.press("Space");
    await expect(input).toBeChecked();

    await expect.poll(() => fieldChanges(page)).toEqual([true, false, true]);
  });

  test("accent paint is opt-in on the switch track", async({ page }) => {
    const neutral = row(page, "jolly-toggle", "modified").locator(".switch");
    const colored = row(page, "jolly-toggle", "colored+modified")
      .locator(".switch");

    expect(await readStyle(neutral, "background-color"))
      .not.toBe(await readStyle(colored, "background-color"));
  });
});
