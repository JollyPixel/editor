
// Import Internal Dependencies
import {
  test,
  expect
} from "../fixtures.ts";
import { openExample } from "../support/gallery.ts";
import { readStyle } from "../support/styles.ts";

test.describe("controls: chrome", () => {
  test("buttons, separators and property rows expose their content", async({ page }) => {
    await openExample(page, "controls/chrome");

    const search = page.locator("jolly-button", { hasText: "Search" });
    await expect(search.locator("jolly-icon")).toHaveCount(1);
    await expect(search).toHaveText("Search");

    const accent = page.locator('jolly-button[variant="accent"] button').first();
    const plain = page.locator('jolly-button[variant="default"] button').first();
    expect(await readStyle(accent, "background-color"))
      .not.toBe(await readStyle(plain, "background-color"));

    await expect(page.locator("jolly-button[disabled] button")).toBeDisabled();
    await expect(
      page.locator('[data-state="Disabled and icon only"] jolly-button[icon-only] button')
    ).toHaveAttribute("aria-label", "Close");
    await expect(
      page.locator("jolly-separator").first().locator('[role="separator"]')
    ).toHaveAttribute("aria-label", "Grouping");

    await expect(page.locator("jolly-separator").nth(1).getByRole("button", { name: "Add" }))
      .toBeVisible();

    const propertyRow = page.locator("jolly-property-row");
    await expect(propertyRow.locator("jolly-button")).toHaveCount(2);
    await expect(propertyRow.locator(".label")).toHaveText("Export");
    await expect(propertyRow).toHaveCSS("--jolly-label-width", "14ch");
  });

  test("a submit button submits its form, a plain button does not", async({ page }) => {
    await openExample(page, "controls/chrome");
    await page.evaluate(() => {
      const form = document.createElement("form");
      form.ariaLabel = "Rename";
      form.dataset.submits = "0";
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        form.dataset.submits = String(Number(form.dataset.submits) + 1);
      });
      const save = document.createElement("jolly-button");
      save.type = "submit";
      save.textContent = "Save";
      const cancel = document.createElement("jolly-button");
      cancel.textContent = "Cancel";
      form.append(save, cancel);
      document.body.append(form);
    });
    const form = page.getByRole("form", { name: "Rename" });

    await form.getByRole("button", { name: "Save" }).click();
    await form.getByRole("button", { name: "Cancel" }).click();

    await expect(form).toHaveAttribute("data-submits", "1");
  });
});
