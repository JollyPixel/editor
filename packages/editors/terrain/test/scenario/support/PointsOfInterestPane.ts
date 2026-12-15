// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";
import { textField } from "@jolly-pixel/e2e";

export class PointsOfInterestPane {
  readonly #panel: Locator;

  constructor(
    page: Page
  ) {
    this.#panel = page.locator("terrain-poi-panel");
  }

  row(
    name: string
  ): Locator {
    return this.#panel.getByRole("option").filter({ hasText: name });
  }

  async add(
    name: string
  ): Promise<void> {
    await this.#panel.getByRole("button", { name: "Add point of interest" }).click();
    const input = textField(this.#panel, "Name");
    await input.fill(name);
    await input.press("Enter");
  }

  async toggleChunkEditing(): Promise<void> {
    await this.#panel.locator("jolly-toggle[data-field=edit-chunks]").click();
  }
}
