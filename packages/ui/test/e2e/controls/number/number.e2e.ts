// Import Third-party Dependencies
import { scrubBy } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect
} from "../../fixtures.ts";
import { fieldRow as row } from "../../support/gallery.ts";
import {
  fieldChanges as changes,
  fieldInputCount,
  recordFieldChanges as recordChanges,
  recordFieldInputs
} from "../../support/events.ts";

test.describe("number", () => {
  test.use({
    example: "controls/number"
  });

  test.beforeEach(async({ page }) => {
    await recordChanges(page);
  });

  test("commits an evaluated, quantised and clamped expression", async({ page }) => {
    const input = row(page, "jolly-number", "default").locator("input");
    await input.fill("1920/2");
    await input.press("Enter");

    await expect.poll(() => changes(page)).toEqual([1]);
  });

  test("a parse error blocks the commit until a valid value clears it", async({ page }) => {
    const field = row(page, "jolly-number", "default");
    const input = field.locator("input");

    await input.fill("alert(1)");
    await input.press("Enter");
    await expect(field).toHaveAttribute("invalid", "");
    await expect(field.locator(".error")).toBeVisible();
    await expect.poll(() => changes(page)).toEqual([]);

    await input.fill("0.25");
    await input.press("Enter");
    await expect(field).not.toHaveAttribute("invalid", "");
    await expect.poll(() => changes(page)).toEqual([0.25]);
  });

  test("a consumer set error is not cleared by the element", async({ page }) => {
    const field = row(page, "jolly-number", "error");
    const input = field.locator("input");
    await input.fill("0.25");
    await input.press("Enter");

    await expect(field.locator(".error")).toHaveText("Value is out of range");
  });

  test("typing emits no jolly-input before the commit", async({ page }) => {
    await recordFieldInputs(page);

    await row(page, "jolly-number", "default").locator("input")
      .pressSequentially("1920/2");

    await expect.poll(() => fieldInputCount(page)).toBe(0);
  });

  test("arrow keys step, Shift coarsens from a refined value, Alt refines", async({ page }) => {
    const input = row(page, "jolly-number", "default").locator("input");
    await input.focus();
    await input.press("ArrowDown");
    await input.press("ArrowDown");
    await input.press("Alt+ArrowUp");
    await input.press("Shift+ArrowUp");

    await expect.poll(() => changes(page)).toEqual([0.49, 0.48, 0.481, 0.581]);
  });

  test("the stepper arrows commit one step per click", async({ page }) => {
    const field = row(page, "jolly-number", "default");
    await field.locator(".stepper[data-direction='up']").click();
    await field.locator(".stepper[data-direction='down']").click({
      modifiers: ["Shift"]
    });

    await expect.poll(() => changes(page)).toEqual([0.51, 0.41]);
  });

  test("dragging the scrub handle commits one stepped value", async({ page }) => {
    await scrubBy(
      page,
      row(page, "jolly-number", "default").locator(".scrub-handle"),
      40
    );

    await expect.poll(() => changes(page)).toEqual([0.6]);
  });

  test("a scrub streams jolly-input and commits once", async({ page }) => {
    const seen = await row(page, "jolly-number", "default").evaluate((element) => {
      const handle = element.shadowRoot?.querySelector(".scrub-handle");
      if (!(handle instanceof HTMLElement)) {
        return null;
      }

      const events: string[] = [];
      element.addEventListener("jolly-input", () => events.push("input"));
      element.addEventListener("jolly-change", () => events.push("change"));

      const box = handle.getBoundingClientRect();
      const y = box.y + (box.height / 2);
      const from = box.x + (box.width / 2);
      const steps: Array<[string, number, number]> = [
        ["pointerdown", from, 1],
        ["pointermove", from + 20, 1],
        ["pointermove", from + 40, 1],
        ["pointerup", from + 40, 0]
      ];
      for (const [type, x, buttons] of steps) {
        handle.dispatchEvent(new PointerEvent(type, {
          bubbles: true,
          composed: true,
          cancelable: true,
          pointerId: 1,
          isPrimary: true,
          button: 0,
          buttons,
          clientX: x,
          clientY: y
        }));
      }

      return events;
    });

    expect(seen).toEqual(["input", "input", "change"]);
  });

  for (const state of ["mixed", "locked"]) {
    test(`a ${state} field refuses scrubbing and keyboard edits`, async({ page }) => {
      const field = row(page, "jolly-number", state);
      const input = field.locator("input");
      await expect(field.locator(".stepper")).toHaveCount(0);

      await scrubBy(page, field.locator(".scrub-handle"), 40);
      await input.focus();
      await input.press("ArrowUp");
      await input.press("Shift+ArrowDown");
      if (state === "locked") {
        await input.pressSequentially("5");
        await input.press("Enter");
      }

      await expect.poll(() => changes(page)).toEqual([]);
    });
  }

  test("the revert button commits the default and then clears", async({ page }) => {
    const field = row(page, "jolly-number", "modified");

    await field.locator(".revert").dispatchEvent("click");

    await expect.poll(() => changes(page)).toEqual([0.5]);
    await expect(field.locator(".revert")).toHaveCount(0);
  });
});
