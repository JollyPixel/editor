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

interface MarkdownHarness {
  edited: string;
  edits: number;
  steps: string[];
  selected: number[];
}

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
    const state: MarkdownHarness = { edited: initial, edits: 0, steps: [], selected: [] };
    Object.assign(window, { harness: state });
    view.addEventListener("markdown-edit", ({ edit }) => {
      state.edits++;
      state.edited = edit.applyTo(state.edited);
      view.markdown = state.edited;
    });
    view.addEventListener("markdown-history", ({ step }) => state.steps.push(step));
    view.addEventListener("markdown-select", ({ anchor, head }) => {
      state.selected = [anchor, head];
    });
  }, markdown);

  return page.locator("jolly-markdown#visual");
}

export function harness(
  page: Page
): Promise<MarkdownHarness> {
  return page.evaluate(() => (window as unknown as { harness: MarkdownHarness; }).harness);
}

export async function edited(
  page: Page
): Promise<string> {
  return (await harness(page)).edited;
}

export function remoteEdit(
  page: Page,
  markdown: string
): Promise<void> {
  return page.evaluate((next) => {
    (window as unknown as { harness: MarkdownHarness; }).harness.edited = next;
    Object.assign(document.querySelector("jolly-markdown") ?? {}, { markdown: next });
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
