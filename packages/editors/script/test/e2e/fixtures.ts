// Import Third-party Dependencies
import type { Page } from "@playwright/test";
import {
  e2eFolder,
  editorFixture
} from "@jolly-pixel/e2e/editor";
import { SCRIPT_KIND } from "@jolly-pixel/asset.script";

// CONSTANTS
export const SCRIPT_SOURCE = "const a = 1;\n";

export { expect } from "@playwright/test";

export function assetEditor(
  name: string,
  source: string,
  kind: string
) {
  return editorFixture({
    async create(catalog) {
      const id = await catalog.create(
        `${e2eFolder()}/${name}`,
        new TextEncoder().encode(source),
        { kind }
      );

      return { id };
    }
  });
}

export const test = assetEditor("Player.ts", SCRIPT_SOURCE, SCRIPT_KIND);

export function scriptText(
  page: Page
): Promise<string> {
  return page.evaluate(() => {
    const editor = window as unknown as {
      scriptEditor?: { document: { text: string; }; };
    };

    return editor.scriptEditor?.document.text ?? "";
  });
}

export async function placeCaretAtEnd(
  page: Page
): Promise<void> {
  const source = page.getByRole("textbox", { name: "Script source" });
  await source.focus();
  await page.keyboard.press("Control+End");
}
