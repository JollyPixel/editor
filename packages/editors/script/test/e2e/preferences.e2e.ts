// Import Third-party Dependencies
import type { Page } from "@playwright/test";

// Import Internal Dependencies
import {
  expect,
  placeCaretAtEnd,
  scriptText,
  test
} from "./fixtures.ts";

// CONSTANTS
const kSource = "const speed = 1;\nexport { speed };";

async function prefer(
  page: Page,
  overrides: Record<string, unknown>
): Promise<void> {
  await page.addInitScript((stored) => {
    localStorage.setItem("jolly-pixel:preferences:code", stored);
  }, JSON.stringify(overrides));
}

test("the drawn code stays under the typed text at another size and font", async({ page }) => {
  await prefer(page, {
    font: "roboto-mono",
    fontSize: 20,
    theme: "gruvbox"
  });
  await page.reload();
  const source = page.getByRole("textbox", { name: "Script source" });
  await expect(source).toBeEditable();

  const fonts = await page.locator("jolly-script-code").evaluate((code) => {
    const text = code.shadowRoot?.querySelector("textarea");
    const line = code.shadowRoot?.querySelector(".line");

    return [text, line].map((element) => {
      const { fontFamily, fontSize, lineHeight } = getComputedStyle(element ?? code);

      return { fontFamily, fontSize, lineHeight };
    });
  });
  expect(fonts[0]).toEqual(fonts[1]);
  expect(fonts[0]).toMatchObject({ fontSize: "20px", lineHeight: "31px" });
  await expect(page.locator("jolly-script-code .token-keyword").first())
    .toHaveCSS("color", /rgb\((251, 73, 52|157, 0, 6)\)/);
});

test("the find field keeps the focus while matches are selected, then replaced", async({ page }) => {
  await placeCaretAtEnd(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(kSource);

  await page.keyboard.press("Control+H");
  await page.keyboard.type("speed");
  const bar = page.getByRole("search");
  await expect(bar.getByRole("status")).toHaveText("1 of 2");
  await expect(bar.getByRole("textbox", { name: "Find" })).toBeFocused();

  await bar.getByRole("textbox", { name: "Replace with" }).fill("pace");
  await bar.getByRole("button", { name: "All" }).click();
  expect(await scriptText(page)).toBe(kSource.replaceAll("speed", "pace"));

  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Script source" })).toBeFocused();
});
