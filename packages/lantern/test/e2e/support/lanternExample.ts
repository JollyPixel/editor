// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";

export class LanternExample {
  readonly page: Page;
  readonly card: Locator;
  readonly progress: Locator;
  readonly spotlight: Locator;
  readonly welcome: Locator;
  readonly welcomeButton: Locator;
  readonly startButton: Locator;
  readonly helpButton: Locator;
  readonly pane: Locator;
  readonly dock: Locator;
  readonly viewport: Locator;

  constructor(
    page: Page
  ) {
    this.page = page;
    this.card = page.getByRole("dialog");
    this.progress = this.card.locator("jolly-progress");
    this.spotlight = page.locator("jolly-lantern .ring");
    this.welcome = page.locator("jolly-lantern-welcome").getByRole("dialog");
    this.welcomeButton = page.getByRole("button", { name: "Welcome", exact: true });
    this.startButton = page.getByRole("button", { name: "Start the tour" });
    this.helpButton = page.getByRole("button", { name: "Help" });
    this.pane = page.locator("#pane");
    this.dock = page.locator("#dock");
    this.viewport = page.getByRole("region", { name: "Viewport" });
  }

  heading(
    name: string
  ): Locator {
    return this.card.getByRole("heading", { name, exact: true });
  }

  button(
    name: string
  ): Locator {
    return this.card.getByRole("button", { name, exact: true });
  }

  welcomePath(
    title: string
  ): Locator {
    return this.page
      .getByRole("group", { name: "Ways to start" })
      .getByRole("button", { name: title });
  }

  async startAt(
    stepTitle: string
  ): Promise<void> {
    await this.startButton.click();
    await this.advanceTo(stepTitle);
  }

  async advanceTo(
    stepTitle: string
  ): Promise<void> {
    const title = this.card.getByRole("heading", { level: 2 });
    let current = await title.innerText();
    while (current !== stepTitle) {
      await this.page.keyboard.press("ArrowRight");
      await this.heading(current).waitFor({ state: "hidden" });
      current = await title.innerText();
    }
  }
}
