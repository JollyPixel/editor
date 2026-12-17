// Import Third-party Dependencies
import type {
  Download,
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
    await this.#submitSignIn(username, "Sign in");
  }

  async claim(
    username: string
  ): Promise<void> {
    await this.root.getByRole("button", {
      name: "Create the owner account"
    }).click();
    await this.#submitSignIn(username, "Create account");
  }

  async #submitSignIn(
    username: string,
    submit: string
  ): Promise<void> {
    const dialog = this.root.locator("studio-sign-in");
    await dialog.getByLabel("Username").fill(username);
    await dialog.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
    await dialog.getByRole("button", {
      name: submit,
      exact: true
    }).click();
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

  async archive(
    slug: string
  ): Promise<void> {
    await this.#choose(slug, "Archive…");
    await confirmDialog(this.#page, `Archive the project "${slug}"?`, "Archive");
  }

  async showArchived(): Promise<void> {
    await this.root.locator("studio-archived-projects summary").click();
  }

  archivedRow(
    slug: string
  ): Locator {
    return this.root.locator(`section[data-archived="${slug}"]`);
  }

  async restoreAs(
    slug: string,
    to: string
  ): Promise<void> {
    await this.archivedRow(slug).getByRole("button", { name: "Restore" }).click();
    const dialog = this.#dialog(`Restore "${slug}" under another name`);
    await dialog.getByRole("textbox").fill(to);
    await dialog.getByRole("button", {
      name: "Restore",
      exact: true
    }).click();
  }

  async downloadArchived(
    slug: string
  ): Promise<Download> {
    await this.archivedRow(slug).getByRole("button", {
      name: `More actions for ${slug}`
    }).click();
    const [download] = await Promise.all([
      this.#page.waitForEvent("download"),
      this.root.getByRole("menuitem", { name: "Download" }).click()
    ]);

    return download;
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
