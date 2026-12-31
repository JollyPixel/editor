// Import Third-party Dependencies
import {
  expect,
  type Locator,
  type Page
} from "@playwright/test";
import {
  dialog,
  textField
} from "@jolly-pixel/e2e";

export class MaterialsPane {
  readonly #page: Page;
  readonly #palette: Locator;

  constructor(
    page: Page
  ) {
    this.#page = page;
    this.#palette = page.locator("terrain-material-palette");
  }

  swatch(
    name: string
  ): Locator {
    return this.#palette
      .getByRole("listbox", { name: "Materials" })
      .getByRole("option")
      .filter({
        has: this.#page.getByText(name, { exact: true })
      });
  }

  async select(
    name: string
  ): Promise<void> {
    await this.swatch(name).click();
    await expect(this.swatch(name)).toHaveAttribute("aria-selected", "true");
  }

  async rename(
    name: string,
    renamed: string
  ): Promise<void> {
    await this.select(name);
    const input = textField(this.#palette, "Name");
    await input.fill(renamed);
    await input.press("Enter");
    await expect(this.swatch(renamed)).toBeVisible();
  }

  async dropImage(
    fileName: string,
    color: string
  ): Promise<void> {
    const dataTransfer = await this.#page.evaluateHandle(async([name, fill]) => {
      const canvas = new OffscreenCanvas(4, 4);
      const context = canvas.getContext("2d");
      if (context === null) {
        throw new Error("The drop canvas has no 2D context.");
      }
      context.fillStyle = fill;
      context.fillRect(0, 0, 4, 4);
      const transfer = new DataTransfer();
      transfer.items.add(new File([await canvas.convertToBlob()], name, { type: "image/png" }));

      return transfer;
    }, [fileName, color]);
    await this.#palette.dispatchEvent("drop", { dataTransfer });
  }

  async replaceImage(
    fileName: string,
    color: string
  ): Promise<void> {
    await this.dropImage(fileName, color);
    await dialog(this.#page, "Import textures")
      .getByRole("button", { name: "Replace" })
      .click();
  }
}
