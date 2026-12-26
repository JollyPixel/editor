// Import Third-party Dependencies
import { expect } from "@playwright/test";
import { TEXT_KIND } from "@jolly-pixel/asset.script";

// Import Internal Dependencies
import { assetEditor } from "../fixtures.ts";

// CONSTANTS
const kSource = "# Notes\n\nFirst line.\n\nSecond line.\n";

const test = assetEditor("Notes.md", kSource, TEXT_KIND);

test("a peer sees where another peer writes in the visual Markdown editor", async({ page, peer }) => {
  const line = page.locator("jolly-markdown p", { hasText: "Second line." });
  await line.click();
  await page.keyboard.press("End");

  const view = peer.locator("jolly-markdown");
  const caret = view.locator(".marks .caret");
  await expect(caret).toHaveCount(1);
  const shown = view.locator("p", { hasText: "Second line." });
  async function distanceToLineEnd(): Promise<number> {
    const [mark, text] = await Promise.all([
      caret.boundingBox(),
      shown.evaluate((element) => {
        const range = document.createRange();
        const text = element.firstChild;
        if (text instanceof Text) {
          range.setStart(text, text.data.length);
        }
        const { left, top } = range.getBoundingClientRect();

        return { left, top };
      })
    ]);

    return mark === null ? Infinity : Math.hypot(mark.x - text.left, mark.y - text.top);
  }
  await expect.poll(distanceToLineEnd).toBeLessThan(2);

  await page.keyboard.type(" More");
  await expect(view.locator("p", { hasText: "Second line. More" })).toBeVisible();
  await expect.poll(distanceToLineEnd).toBeLessThan(2);

  await page.keyboard.press("Shift+Home");
  await expect(view.locator(".marks .selection")).toHaveCount(1);
});
