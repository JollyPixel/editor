// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect
} from "../fixtures.ts";
import { fieldRow as row, openExample } from "../support/gallery.ts";

test.describe("controls: field painting", () => {
  test("step sizes share one stable label column", async({ page }) => {
    await openExample(page, "scenarios/step-sizes");

    const fields = page.locator(
      ".scenario-grid :is(jolly-number, jolly-slider, jolly-range)"
    );
    await expect(fields).toHaveCount(8);
    await expect(fields.first()).toHaveCSS("--jolly-label-width", "10ch");

    const widths = await fields.locator(".label-cell").evaluateAll(
      (labels) => labels.map((label) => label.getBoundingClientRect().width)
    );
    expect(new Set(widths).size).toBe(1);
    expect(widths[0]).toBeGreaterThan(60);
  });

  test("slider value edges stay aligned across field chrome", async({ page }) => {
    await openExample(page, "controls/slider");

    const states = [
      "default",
      "modified",
      "locked",
      "peers",
      "mixed+modified"
    ];
    const boxes = await Promise.all(states.map(
      (state) => measureBox(row(page, "jolly-slider", state).locator(".value"))
    ));
    const starts = boxes.map((box) => box.x);
    const ends = boxes.map((box) => box.x + box.width);

    expect(new Set(starts).size).toBe(1);
    expect(new Set(ends).size).toBe(1);
  });
});
