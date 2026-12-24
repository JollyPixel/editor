// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";

export class SettingsPage {
  readonly root: Locator;

  constructor(
    page: Page
  ) {
    this.root = page.locator("studio-settings");
  }

  section(
    name: string
  ): Locator {
    return this.root
      .getByRole("navigation", { name: "Settings sections" })
      .getByRole("button", { name, exact: true });
  }

  editor(
    name: string
  ): Locator {
    return this.root.locator(`[data-section="editor:${name}"]`);
  }

  async signOut(): Promise<void> {
    await this.section("Account").click();
    await this.root.getByRole("button", { name: "Sign out" }).click();
  }
}
