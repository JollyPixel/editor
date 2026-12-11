// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";

// Import Internal Dependencies
import {
  dialog,
  textField
} from "../browser/locators.ts";

export class EditorToolbar {
  readonly root: Locator;
  readonly assets: Locator;
  readonly history: Locator;
  readonly saveButton: Locator;
  readonly readOnly: Locator;
  readonly restoreButton: Locator;
  readonly deleteButton: Locator;
  readonly backButton: Locator;
  readonly moreButton: Locator;
  readonly error: Locator;
  readonly #page: Page;
  readonly #switcher: Locator;
  readonly #versions: Locator;

  constructor(
    page: Page
  ) {
    this.#page = page;
    this.root = page.locator("jolly-editor-toolbar");
    this.#switcher = this.root.getByRole("dialog", { name: "Switch asset" });
    this.#versions = this.root.getByRole("dialog", { name: "Version history" });
    this.assets = this.root.getByTitle("Switch asset");
    this.history = this.root.getByTitle("Version history");
    this.saveButton = this.#versions.getByRole("button", { name: "Save version" });
    this.readOnly = this.root.getByText("Read-only", { exact: true });
    this.restoreButton = this.root.getByRole("button", {
      name: "Restore this version"
    });
    this.deleteButton = this.root.getByRole("button", {
      name: "Delete this version"
    });
    this.backButton = this.root.getByRole("button", {
      name: "Back to current"
    });
    this.moreButton = this.root.getByRole("button", { name: "More actions" });
    this.error = this.root.getByRole("alert");
  }

  async saveVersion(
    name: string,
    message = ""
  ): Promise<void> {
    await this.history.click();
    await this.saveButton.click();
    const newTag = dialog(this.#page, "New tag");
    await textField(newTag, "Name").fill(name);
    if (message !== "") {
      await textField(newTag, "Message").fill(message);
    }
    await newTag.getByRole("button", { name: "Create" }).click();
    await newTag.waitFor({ state: "hidden" });
  }

  async openAsset(
    label: string | RegExp
  ): Promise<void> {
    await this.assets.click();
    await this.#switcher
      .getByRole("button")
      .filter({ hasText: label })
      .first()
      .click();
  }

  async viewVersion(
    label: string | RegExp
  ): Promise<void> {
    await this.history.click();
    await this.#versions
      .getByRole("button")
      .filter({ hasText: label })
      .first()
      .click();
  }

  async runAction(
    label: string
  ): Promise<void> {
    await this.moreButton.click();
    await this.#page.getByRole("menuitem", { name: label }).click();
  }

  async confirm(
    heading: string,
    button: string
  ): Promise<void> {
    await dialog(this.#page, heading)
      .getByRole("button", { name: button })
      .click();
  }
}
