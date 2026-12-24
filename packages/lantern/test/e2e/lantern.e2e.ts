// Import Third-party Dependencies
import {
  measureBox,
  measureCenter,
  measureWidth
} from "@jolly-pixel/e2e";
import {
  expect,
  test as base,
  type Locator
} from "@playwright/test";

// Import Internal Dependencies
import { LanternExample } from "./support/lanternExample.ts";

// CONSTANTS
const kHolePadding = 6;

const test = base.extend<{ example: LanternExample; }>({
  example: async({ page }, use) => {
    await page.goto("/");

    await use(new LanternExample(page));
  }
});

async function roundedBox(
  locator: Locator
): Promise<number[]> {
  const { x, y, width, height } = await measureBox(locator);

  return [x, y, width, height].map(Math.round);
}

test.describe("jolly-lantern", () => {
  test("keeps the spotlight on a passive target and blocks clicks on it", async({ example, page }) => {
    await example.startAt("Blocks");
    await expect.poll(() => measureWidth(example.spotlight))
      .toBeCloseTo(await measureWidth(example.pane) + (kHolePadding * 2), 0);

    await example.pane.evaluate((element) => {
      element.style.width = "320px";
      element.addEventListener("click", () => element.setAttribute("data-clicked", ""));
    });
    await expect.poll(() => measureWidth(example.spotlight))
      .toBeCloseTo(320 + (kHolePadding * 2), 0);

    const center = await measureCenter(example.pane);
    await page.mouse.click(center.x, center.y);
    await expect(example.pane).not.toHaveAttribute("data-clicked");
  });

  test("fits the spotlight to a docked pane, its tab included", async({ example }) => {
    await example.startAt("Docked pane");

    await expect.poll(() => roundedBox(example.spotlight)).toEqual(await roundedBox(example.dock));
  });

  test("lets clicks reach the target of an interactive step", async({ example, page }) => {
    await example.startButton.click();
    await expect(example.progress).toHaveJSProperty("value", 1);
    await expect(example.progress).toHaveJSProperty("max", 7);
    await expect(example.progress).not.toHaveAttribute("animated");

    await example.advanceTo("Click the viewport");
    await expect(example.progress).toHaveJSProperty("value", 6);
    await expect(example.progress).toHaveAttribute("animated");
    await expect(example.button("Waiting…")).toBeDisabled();
    await expect.poll(() => measureWidth(example.spotlight))
      .toBeCloseTo(await measureWidth(example.viewport) + (kHolePadding * 2), 0);

    const viewport = await measureBox(example.viewport);
    await page.mouse.click(viewport.x + 20, viewport.y + 20);
    await expect(example.viewport.getByRole("status")).toHaveText("1");
    await expect(example.heading("Missing target")).toBeVisible();
  });

  test("flips the card to the side that fits", async({ example }) => {
    await example.startAt("Near the edge");
    const target = await measureBox(example.helpButton);

    await expect.poll(async() => {
      const card = await measureBox(example.card);

      return card.x + card.width;
    }).toBeLessThanOrEqual(target.x);
  });

  test("Escape skips the tour and gives focus back", async({ example, page }) => {
    await example.startButton.click();
    await expect(example.button("Next")).toBeFocused();

    await page.keyboard.press("Escape");

    await expect(example.card).toHaveCount(0);
    await expect(example.startButton).toBeFocused();
  });

  test("starts a tour from the path picked in the welcome, and none on Escape", async({ example, page }) => {
    await example.welcomeButton.click();
    await expect(example.welcomePath("Full course")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(example.welcome).toBeHidden();
    await expect(example.card).toHaveCount(0);

    await example.welcomeButton.click();
    await example.welcomePath("Quick start").click();
    await expect(example.welcome).toBeHidden();
    await expect(example.heading("Welcome")).toBeVisible();
  });

  test("offers the next tour of the chosen course on the last step", async({ example }) => {
    await example.welcomeButton.click();
    await example.welcomePath("Full course").press("Enter");
    await example.advanceTo("Click the viewport");
    await example.viewport.click();
    const followUp = example.button("Next tour: More tours");
    await expect(followUp).toBeFocused();

    await followUp.press("Enter");

    await expect(example.heading("Chained tour")).toBeVisible();
  });
});
