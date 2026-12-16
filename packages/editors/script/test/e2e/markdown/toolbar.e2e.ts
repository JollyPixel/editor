// Import Internal Dependencies
import {
  SAMPLE_DOCUMENT,
  caretAt,
  edited,
  expect,
  mountEditable,
  test
} from "./fixtures.ts";

test("the toolbar follows the caret, marks the selection and changes the block type", async({ page }) => {
  const view = await mountEditable(page, SAMPLE_DOCUMENT);
  const style = view.locator("jolly-markdown-toolbar .style");

  await caretAt(page, view.locator("h1"), "End");
  await expect(style).toContainText("Heading 1");
  await caretAt(page, view.locator("li", { hasText: "two" }), "End");
  await expect(view.getByRole("button", { name: "Bulleted list" })).toHaveAttribute("aria-pressed", "true");

  await caretAt(page, view.locator("p", { hasText: "Second paragraph." }), "Home");
  await page.keyboard.press("Control+Shift+ArrowRight");
  await view.getByRole("button", { name: "Bold (Ctrl+B)" }).click();
  await expect.poll(() => edited(page)).toContain("**Second** paragraph.");
  await expect(view.getByRole("button", { name: "Bold (Ctrl+B)" })).toHaveAttribute("aria-pressed", "true");

  await style.click();
  await view.getByRole("menuitemcheckbox", { name: "Heading 2" }).click();
  await expect.poll(() => edited(page)).toContain("\n\n## **Second** paragraph.\n\n");
  await expect(style).toContainText("Heading 2");
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await expect.poll(() => edited(page)).toContain("\n\n## **Second** paragraph.!\n\n");

  await view.getByRole("button", { name: "Quote" }).click();
  await expect.poll(() => edited(page)).toContain("\n\n> **Second** paragraph.!\n\n");
  await view.getByRole("button", { name: "Quote" }).click();
  await expect.poll(() => edited(page)).toContain("\n\n**Second** paragraph.!\n\n");
});

test("a list button gathers the selected blocks, and takes one item back out", async({ page }) => {
  const view = await mountEditable(page, "One\n\nTwo\n\nThree");

  await view.locator("p", { hasText: "One" }).click();
  await page.keyboard.press("Control+a");
  await view.getByRole("button", { name: "Numbered list" }).click();
  await expect.poll(() => edited(page)).toBe("1. One\n2. Two\n3. Three");

  await view.locator("li", { hasText: "Two" }).click();
  await view.getByRole("button", { name: "Numbered list" }).click();
  await expect.poll(() => edited(page)).toBe("1. One\n\nTwo\n\n3. Three");
});

test("Ctrl+Shift+K links the selection, then edits and removes the link", async({ page }) => {
  const view = await mountEditable(page, SAMPLE_DOCUMENT);
  const address = view.getByRole("textbox", { name: "Link address" });

  await caretAt(page, view.locator("p", { hasText: "Second paragraph." }), "End");
  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("Control+Shift+k");
  await address.fill("https://example.org");
  await page.keyboard.press("Enter");
  await expect.poll(() => edited(page)).toContain("\n\n[Second paragraph.](https://example.org)\n\n");

  await page.keyboard.press("Control+Shift+k");
  await expect(address).toHaveValue("https://example.org");
  await address.fill("https://example.net");
  await page.keyboard.press("Enter");
  await expect.poll(() => edited(page)).toContain("\n\n[Second paragraph.](https://example.net)\n\n");

  await page.keyboard.press("Control+Shift+k");
  await view.getByRole("button", { name: "Remove" }).click();
  await expect.poll(() => edited(page)).toBe(SAMPLE_DOCUMENT);
});
