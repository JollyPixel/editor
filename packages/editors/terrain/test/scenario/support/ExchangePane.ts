// Import Node.js Dependencies
import { readFile } from "node:fs/promises";

// Import Third-party Dependencies
import {
  expect,
  type Download,
  type Locator,
  type Page
} from "@playwright/test";

export interface ExchangedFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export class ExchangePane {
  readonly status: Locator;
  readonly #page: Page;
  readonly #panel: Locator;

  constructor(
    page: Page
  ) {
    this.#page = page;
    this.#panel = page.locator("terrain-exchange-panel");
    this.status = this.#panel.getByRole("status");
  }

  async exportHeightmap(): Promise<ExchangedFile[]> {
    const downloads: Download[] = [];
    function collect(
      download: Download
    ): void {
      downloads.push(download);
    }
    this.#page.on("download", collect);
    try {
      await this.#action("whole-terrain").click();
      await this.#action("export-heightmap").click();
      await expect.poll(() => downloads.length).toBe(2);
    }
    finally {
      this.#page.off("download", collect);
    }

    return Promise.all(downloads.map(async(download) => {
      return {
        name: download.suggestedFilename(),
        mimeType: "application/octet-stream",
        buffer: await readFile(await download.path())
      };
    }));
  }

  async importHeightmap(
    files: ExchangedFile[],
    highest: number
  ): Promise<void> {
    const choosing = this.#page.waitForEvent("filechooser");
    await this.#action("choose-heightmap").click();
    const chooser = await choosing;
    await chooser.setFiles(files);

    const confirm = this.#action("import-heightmap");
    await expect(confirm).toBeVisible();
    const input = this.#panel.locator("jolly-number[data-field=max]").getByRole("textbox");
    await input.fill(String(highest));
    await input.press("Enter");
    await confirm.click();
    await expect(this.status).toHaveText("Heightmap imported.");
  }

  #action(
    name: string
  ): Locator {
    return this.#panel.locator(`[data-action="${name}"]`);
  }
}
