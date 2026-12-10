// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";

export class WelcomeDialog {
  readonly root: Locator;

  readonly #element: Locator;

  constructor(
    page: Page
  ) {
    this.#element = page.locator("jolly-lantern-welcome");
    this.root = this.#element.getByRole("dialog");
  }

  path(
    title: string
  ): Locator {
    return this.#element
      .getByRole("group", { name: "Ways to start" })
      .getByRole("button", { name: title });
  }
}
