// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect
} from "../../fixtures.ts";
import { fieldRow as row, openExample } from "../../support/gallery.ts";
import {
  fieldChanges,
  recordFieldChanges
} from "../../support/events.ts";
import { readStyle } from "../../support/styles.ts";

test.describe("checkbox", () => {
  test.use({
    example: "controls/checkbox"
  });

  test.beforeEach(async({ page }) => {
    await recordFieldChanges(page);
  });

  test("real clicks toggle without the native rollback race", async({ page }) => {
    const box = row(page, "jolly-checkbox", "default").locator("input");

    await box.click();
    await expect(box).toBeChecked();
    await box.click();
    await expect(box).not.toBeChecked();

    await expect.poll(() => fieldChanges(page)).toEqual([true, false]);
  });

  test("a mixed checkbox is indeterminate and resolves to true", async({ page }) => {
    const box = row(page, "jolly-checkbox", "mixed").locator("input");

    expect(
      await box.evaluate((node: HTMLInputElement) => node.indeterminate)
    ).toBe(true);
    await box.click();
    await expect(box).toBeChecked();

    await expect.poll(() => fieldChanges(page)).toEqual([true]);
  });

  test("clicking the background away from the box toggles it", async({ page }) => {
    const field = row(page, "jolly-checkbox", "default");
    const target = field.locator(".checkbox");
    const [targetBox, inputBox] = await Promise.all([
      measureBox(target),
      measureBox(field.locator("input"))
    ]);
    expect(targetBox.width).toBeGreaterThan(inputBox.width);

    const resting = await readStyle(target, "background-image", "::before");
    await target.hover();
    await expect.poll(
      () => readStyle(target, "background-image", "::before")
    ).not.toBe(resting);

    await target.click({
      position: {
        x: targetBox.width - 2,
        y: targetBox.height / 2
      }
    });
    await expect(field.locator("input")).toBeChecked();
  });

  test("inert states refuse both the box and the background", async({ page }) => {
    for (const state of ["disabled", "readonly", "locked"]) {
      const field = row(page, "jolly-checkbox", state);
      const input = field.locator("input");

      await input.click({ force: true });
      await field.locator(".checkbox").click({ force: true });
      await expect(input).not.toBeChecked();
    }

    await expect.poll(() => fieldChanges(page)).toEqual([]);
  });

  test("the expanded background is opt-in", async({ page }) => {
    const field = row(page, "jolly-checkbox", "default");

    expect(
      await field.evaluate(
        () => document.createElement("jolly-checkbox").clickableBackground
      )
    ).toBe(false);

    await field.evaluate(
      (element) => element.removeAttribute("clickable-background")
    );
    await expect(field.locator(".checkbox"))
      .not.toHaveCSS("position", "relative");

    const [value, input] = await Promise.all([
      measureBox(field.locator(".value")),
      measureBox(field.locator("input"))
    ]);
    expect(input.x).toBe(value.x);
  });
});

test.describe("flags", () => {
  test("real clicks toggle one bit without the native rollback race", async({ page }) => {
    await openExample(page, "controls/flags");
    await recordFieldChanges(page);

    const box = row(page, "jolly-flags", "default").getByLabel("Player");
    await box.click();
    await expect(box).toBeChecked();
    await box.click();
    await expect(box).not.toBeChecked();

    await expect.poll(() => fieldChanges(page)).toEqual([0b0111, 0b0101]);
  });
});
