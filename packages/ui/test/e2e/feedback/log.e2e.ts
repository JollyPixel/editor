// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect
} from "../fixtures.ts";
import { openExample } from "../support/gallery.ts";
import { runUntilGone } from "../support/clock.ts";

test.describe("Log", () => {
  test.beforeEach(async({ page }) => {
    await page.clock.install();
    await openExample(page, "feedback/log");
  });

  test("stacks the newest entry at the bottom", async({ page }) => {
    const status = page.locator("[data-action=log-status]");
    await status.click();
    await status.click();

    const rows = page.locator("jolly-log .content");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Camera switched to pivot");
    await expect(rows.nth(1)).toContainText("Camera switched to free fly");
    expect((await measureBox(rows.nth(0))).y)
      .toBeGreaterThan((await measureBox(rows.nth(1))).y);
  });

  test("announces politely and reflects empty until cleared", async({ page }) => {
    const log = page.locator("jolly-log");
    await expect(log).toHaveAttribute("role", "log");
    await expect(log).toHaveAttribute("aria-live", "polite");
    await expect(log).toHaveAttribute("aria-relevant", "additions");
    await expect(log).toHaveAttribute("empty", "");

    await page.locator("[data-action=log-status]").click();
    await expect(log).not.toHaveAttribute("empty", "");

    await page.locator("[data-action=log-clear]").click();
    await runUntilGone(page, log.locator(".content"));
    await expect(log).toHaveAttribute("empty", "");
  });
});
