// Import Internal Dependencies
import {
  test,
  expect
} from "../../fixtures.ts";
import { fieldRow as row } from "../../support/gallery.ts";
import { readStyle } from "../../support/styles.ts";

test.describe("colored fields", () => {
  test.use({
    example: "controls/checkbox"
  });

  test("a root accent override reaches only colored fields", async({ page }) => {
    const neutral = row(page, "jolly-checkbox", "default").locator("input");
    const colored = row(page, "jolly-checkbox", "colored").locator("input");
    const neutralBefore = await readStyle(neutral, "accent-color");

    await page.locator("gallery-root").evaluate((root: HTMLElement) => {
      root.style.setProperty("--jolly-accent-fill", "rgb(255, 102, 0)");
    });

    await expect(colored).toHaveCSS("accent-color", "rgb(255, 102, 0)");
    await expect(neutral).toHaveCSS("accent-color", neutralBefore);
  });
});
