// Import Third-party Dependencies
import {
  test as base,
  type Locator,
  type Page
} from "@playwright/test";

// CONSTANTS
export const SAMPLE_DOCUMENT = [
  "# Title",
  "First *paragraph* with a [link](https://example.com).",
  "Second paragraph.",
  "```ts\nconst x = 1;\n```",
  "- one\n- two",
  "Last paragraph."
].join("\n\n");

export { expect } from "@playwright/test";

export const test = base.extend({
  page: async({ page }, use) => {
    await page.goto("/test/e2e/markdown/page.html");
    await use(page);
  }
});

export async function mountEditable(
  page: Page,
  markdown: string
): Promise<Locator> {
  await page.evaluate((initial) => {
    const view = document.createElement("jolly-markdown");
    view.id = "visual";
    view.style.cssText = "position:fixed;inset:0;z-index:100;overflow:auto;padding:24px;background:#fff";
    document.body.append(view);
    view.markdown = initial;
    view.editable = true;
    const harness = window as unknown as { edited: string; steps: string[]; };
    harness.edited = initial;
    harness.steps = [];
    view.addEventListener("markdown-edit", ({ edit }) => {
      harness.edited = edit.applyTo(harness.edited);
      view.markdown = harness.edited;
    });
    view.addEventListener("markdown-history", ({ step }) => harness.steps.push(step));
  }, markdown);

  return page.locator("jolly-markdown#visual");
}

export function edited(
  page: Page
): Promise<string> {
  return page.evaluate(() => (window as unknown as { edited: string; }).edited);
}

export function remoteEdit(
  page: Page,
  markdown: string
): Promise<void> {
  return page.evaluate((next) => {
    const view = Array.from(document.querySelectorAll("jolly-markdown"))
      .find((element) => element.id === "visual");
    (window as unknown as { edited: string; }).edited = next;
    if (view !== undefined) {
      view.markdown = next;
    }
  }, markdown);
}

export function paste(
  view: Locator,
  text: string
): Promise<void> {
  return view.evaluate((element, pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", pasted);
    clipboardData.setData("text/html", `<h1>${pasted}</h1>`);
    element.shadowRoot?.querySelector("article")?.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true })
    );
  }, text);
}

export async function caretAt(
  page: Page,
  line: Locator,
  key: "Home" | "End"
): Promise<void> {
  await line.click();
  await page.keyboard.press(key);
}
