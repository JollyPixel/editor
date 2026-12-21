// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect,
  type Locator
} from "../fixtures.ts";

function isOpen(
  details: Locator
): Promise<boolean> {
  return details.evaluate((element) => element.matches(":popover-open"));
}

test.describe("scene controls", () => {
  test.use({
    example: "controls/scene-controls"
  });

  test("renders a positioned card of declarative entries", async({ page }) => {
    const controls = page.locator("jolly-controls");
    const entries = controls.locator("jolly-control");

    await expect(controls).toBeVisible();
    await expect(controls).toHaveAttribute("position", "bottom-left");
    await expect(entries).toHaveCount(5);
    await expect(controls.locator("kbd").first()).toHaveText("W");

    const boxes = await Promise.all(
      [0, 1, 2, 3].map((index) => measureBox(entries.nth(index)))
    );
    expect(boxes[1].y).toBe(boxes[0].y);
    expect(boxes[2].y).toBe(boxes[0].y);
    expect(boxes[3].y).toBeGreaterThan(boxes[0].y + boxes[0].height);
  });

  test("creates an entry from script with its list item role", async({ page }) => {
    const role = await page.evaluate(async() => {
      await customElements.whenDefined("jolly-control");
      const control = document.createElement("jolly-control");
      document.body.append(control);

      return control.getAttribute("role");
    });

    expect(role).toBe("listitem");
  });

  test("hovering the information icon reveals the description above it", async({ page }) => {
    const control = page.locator("jolly-control").first();
    const button = control.locator(".details-button");
    const details = control.locator(".details");

    await button.hover();
    await expect.poll(() => isOpen(details)).toBe(true);

    const [buttonBox, detailsBox] = await Promise.all([
      measureBox(button),
      measureBox(details)
    ]);
    expect(detailsBox.y + detailsBox.height).toBeLessThanOrEqual(buttonBox.y);
    expect(Math.abs(
      (detailsBox.x + (detailsBox.width / 2)) -
      (buttonBox.x + (buttonBox.width / 2))
    )).toBeLessThanOrEqual(1);
  });

  test("clicking the information icon opens the description", async({ page }) => {
    const control = page.locator("jolly-control").first();

    await control.locator(".details-button").click();
    await expect.poll(() => isOpen(control.locator(".details"))).toBe(true);
  });

  test("clicking the information icon keeps a hover-opened description open", async({ page }) => {
    const control = page.locator("jolly-control").first();
    const button = control.locator(".details-button");
    const details = control.locator(".details");

    await button.hover();
    await expect.poll(() => isOpen(details)).toBe(true);
    await button.click();

    expect(await isOpen(details)).toBe(true);
  });
});
