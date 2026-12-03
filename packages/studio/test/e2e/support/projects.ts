// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";

// Import Internal Dependencies
import { E2E_PASSWORD } from "./account.ts";

export class ProjectsPage {
  readonly root: Locator;
  readonly header: Locator;
  readonly error: Locator;
  readonly newProjectButton: Locator;
  readonly #page: Page;

  constructor(
    page: Page
  ) {
    this.#page = page;
    this.root = page.locator("studio-projects");
    this.header = this.root.locator("main > header");
    this.error = this.root.getByRole("alert");
    this.newProjectButton = this.root.getByRole("button", {
      name: "New project"
    });
  }

  async goto(): Promise<void> {
    await this.#page.goto("/");
  }

  async signIn(
    username: string
  ): Promise<void> {
    await this.header.getByRole("button", {
      name: "Sign in"
    }).click();
    const form = this.root.getByRole("form", { name: "Sign in" });
    await form.getByLabel("Username").fill(username);
    await form.getByLabel("Password").fill(E2E_PASSWORD);
    await form.getByRole("button", { name: "Sign in" }).click();
  }

  row(
    slug: string
  ): Locator {
    return this.root.locator(`section[data-project="${slug}"]`);
  }

  async create(
    slug: string
  ): Promise<void> {
    await this.newProjectButton.click();
    const dialog = this.root.locator("studio-project-name jolly-dialog");
    await dialog.getByRole("textbox").fill(slug);
    await dialog.getByRole("button", {
      name: "Create",
      exact: true
    }).click();
  }

  async import(
    slug: string,
    archive: Buffer
  ): Promise<void> {
    await this.root.getByRole("button", { name: "Import…" }).click();
    const dialog = this.root.locator("studio-import-project jolly-dialog");
    await dialog.locator("input[type=file]").setInputFiles({
      name: "archive.zip",
      mimeType: "application/zip",
      buffer: archive
    });
    await dialog.getByRole("textbox").fill(slug);
    await dialog.getByRole("button", {
      name: "Import",
      exact: true
    }).click();
  }

  async rename(
    slug: string,
    to: string
  ): Promise<void> {
    await this.#choose(slug, "Rename…");
    const dialog = this.#dialog(`Rename "${slug}"`);
    await dialog.getByRole("textbox").fill(to);
    await dialog.getByRole("button", {
      name: "Rename",
      exact: true
    }).click();
  }

  async remove(
    slug: string
  ): Promise<void> {
    await this.#choose(slug, "Delete…");
    await confirmDialog(this.#page, `Delete the project "${slug}"?`, "Delete");
  }

  async #choose(
    slug: string,
    action: string
  ): Promise<void> {
    await this.row(slug).getByRole("button", {
      name: `More actions for ${slug}`
    }).click();
    await this.root.getByRole("menuitem", { name: action }).click();
  }

  #dialog(
    title: string
  ): Locator {
    return this.#page.locator("jolly-dialog").filter({ hasText: title });
  }
}

export function confirmDialog(
  page: Page,
  title: string,
  action: string
): Promise<void> {
  return page.locator("jolly-dialog")
    .filter({ hasText: title })
    .getByRole("button", {
      name: action,
      exact: true
    })
    .click();
}
