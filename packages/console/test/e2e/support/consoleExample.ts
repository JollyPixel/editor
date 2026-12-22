// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";
import { CommandConsole } from "@jolly-pixel/e2e";

// CONSTANTS
const kBulkVariables = 40;

export class ConsoleExample extends CommandConsole {
  readonly page: Page;
  readonly options: Locator;
  readonly completion: Locator;
  readonly usage: Locator;
  readonly scope: Locator;
  readonly lastEntry: Locator;
  readonly script: Locator;
  readonly scriptEditor: Locator;
  readonly scriptStatus: Locator;

  constructor(
    page: Page
  ) {
    super(page);

    const root = page.locator("jolly-console");
    this.page = page;
    this.options = page.getByRole("option");
    this.completion = root.locator(".ghost .suffix");
    this.usage = root.locator("#usage");
    this.scope = root.locator(".scope");
    this.lastEntry = this.log.locator(".entry").last();
    this.script = page.locator("jolly-console-script");
    this.scriptEditor = page.getByRole("textbox", { name: "Variables script" });
    this.scriptStatus = this.script.getByRole("status");
  }

  async visit(): Promise<void> {
    await this.page.goto("/");
  }

  group(
    name: string
  ): Locator {
    return this.page.getByRole("group", { name });
  }

  output(
    name: string
  ): Locator {
    return this.page.locator(`output#${name}`);
  }

  async registerBulk(
    description = "Bulk item"
  ): Promise<void> {
    await this.page.evaluate(({ count, description }) => {
      const bulk = document.querySelector("jolly-console")?.console
        ?.registerNamespace("bulk");
      for (let index = 0; index < count; index++) {
        bulk?.registerVariable(`item${index}`, {
          type: "number",
          description,
          get: () => index,
          set: () => undefined
        });
      }
    }, { count: kBulkVariables, description });
  }
}
