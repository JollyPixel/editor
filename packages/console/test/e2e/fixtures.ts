// Import Third-party Dependencies
import { test as base } from "@playwright/test";

// Import Internal Dependencies
import { ConsoleExample } from "./support/consoleExample.ts";

export { expect } from "@playwright/test";

export const test = base.extend<{ example: ConsoleExample; }>({
  example: async({ page }, use) => {
    const example = new ConsoleExample(page);
    await example.visit();

    await use(example);
  }
});
