// Import Third-party Dependencies
import {
  hold,
  measureCenter
} from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect,
  type Locator,
  type Page
} from "../../fixtures.ts";
import { fieldRow } from "../../support/gallery.ts";
import {
  fieldChanges,
  fieldInputValues,
  recordFieldChanges,
  recordFieldInputs
} from "../../support/events.ts";

// CONSTANTS
const kDefault = {
  type: "cubicBezier",
  x1: 0.42,
  y1: 0,
  x2: 0.58,
  y2: 1
};

async function lastChange(
  page: Page
): Promise<unknown> {
  return (await fieldChanges(page)).at(-1);
}

async function openEditor(
  field: Locator
): Promise<Locator> {
  await field.locator("button.trigger").click();

  const popover = field.locator(".popover");
  await expect(popover).toBeVisible();
  await popover.evaluate((element) => Promise.all(
    element.getAnimations().map((animation) => animation.finished)
  ));

  return popover;
}

async function dragHandleUp(
  page: Page,
  handle: Locator
): Promise<void> {
  const center = await measureCenter(handle);
  await hold(page, center, {
    x: center.x,
    y: center.y - 40
  }, 3);
  await page.mouse.up();
}

test.describe("easing: popup", () => {
  test.use({
    example: "controls/easing"
  });

  test.beforeEach(async({ page }) => {
    await recordFieldChanges(page);
    await recordFieldInputs(page);
  });

  test("opens on the thumbnail and focuses the first handle", async({ page }) => {
    const field = fieldRow(page, "jolly-easing", "default");
    const popover = await openEditor(field);

    await expect(field.locator("button.trigger"))
      .toHaveAttribute("aria-expanded", "true");
    await expect(popover.locator('.handle[data-handle="1"]')).toBeFocused();
  });

  test("dragging a handle streams inputs then commits on release", async({ page }) => {
    const popover = await openEditor(fieldRow(page, "jolly-easing", "default"));

    await dragHandleUp(page, popover.locator('.handle[data-handle="1"]'));

    await expect.poll(async() => (await fieldInputValues(page)).length).toBeGreaterThan(0);
    await expect.poll(() => lastChange(page)).toMatchObject({
      type: "cubicBezier",
      x1: 0.42,
      x2: 0.58,
      y2: 1
    });
    const change = await lastChange(page);
    expect(change).not.toEqual(kDefault);
  });

  test("Escape reverts to the easing held when the popup opened", async({ page }) => {
    const field = fieldRow(page, "jolly-easing", "default");
    const popover = await openEditor(field);

    await popover.locator('.handle[data-handle="2"]').press("Shift+ArrowUp");
    await expect.poll(() => lastChange(page)).toEqual({
      ...kDefault,
      y2: 1.1
    });

    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect.poll(() => lastChange(page)).toEqual(kDefault);
    await expect(field.locator("button.trigger")).toBeFocused();
  });

  test("changing the type emits only easing values", async({ page }) => {
    const popover = await openEditor(fieldRow(page, "jolly-easing", "default"));

    await popover.locator('jolly-select[label="type"] select').selectOption({ label: "Elastic" });
    await expect.poll(() => lastChange(page)).toEqual({
      type: "elastic",
      direction: "out",
      amplitude: 1,
      period: 0.3
    });

    await popover.locator('jolly-select[label="direction"] select').selectOption({ label: "In-out" });
    await expect.poll(() => lastChange(page)).toMatchObject({
      type: "elastic",
      direction: "inOut"
    });
    expect((await fieldChanges(page)).every((value) => typeof value === "object")).toBe(true);
  });

  test("does not open from a disabled row", async({ page }) => {
    const field = fieldRow(page, "jolly-easing", "disabled");
    await field.locator("button.trigger").click({ force: true });

    await expect(field.locator(".popover")).toBeHidden();
  });
});

test.describe("easing editor: standalone panel", () => {
  test.use({
    example: "controls/easing-editor"
  });

  test("a parameter field writes a normalized easing", async({ page }) => {
    const panel = page.locator('[data-panel="steps"]');
    const count = panel.locator('jolly-spin-slider[data-parameter="count"] input');

    await count.fill("8.4");
    await count.press("Enter");

    await expect(page.locator('[data-readout="steps"]'))
      .toHaveText(JSON.stringify({
        type: "steps",
        count: 8,
        fromStart: false
      }));
  });

  test("a readonly editor ignores handle keys", async({ page }) => {
    const handle = page.locator('[data-panel="readonly"] .handle[data-handle="1"]');
    const readout = page.locator('[data-readout="readonly"]');
    const before = await readout.textContent();

    await handle.focus();
    await page.keyboard.press("ArrowUp");

    await expect(readout).toHaveText(before ?? "");
  });
});
