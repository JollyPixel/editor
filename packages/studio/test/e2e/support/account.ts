// Import Node.js Dependencies
import { randomUUID } from "node:crypto";

// Import Third-party Dependencies
import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page
} from "@playwright/test";
import {
  ACCOUNTS_URL_PATH,
  prehashPassword,
  type AccountReply
} from "@jolly-pixel/accounts";
import { CONFIRMATION_HEADER } from "@jolly-pixel/server";

// CONSTANTS
export const E2E_PASSWORD = "e2e-password";

export function uniqueUsername(): string {
  return `e2e-${randomUUID().slice(0, 8)}`;
}

export interface RegisterOptions {
  project?: string;
}

export async function registerAccount(
  request: APIRequestContext,
  options: RegisterOptions = {}
): Promise<string> {
  const { project = "" } = options;
  const username = uniqueUsername();
  const response = await request.post(`${project}${ACCOUNTS_URL_PATH}register`, {
    data: {
      username,
      password: await prehashPassword(username, E2E_PASSWORD)
    }
  });
  expect(response.ok()).toBe(true);

  return username;
}

export async function signInAccount(
  request: APIRequestContext,
  username: string
): Promise<void> {
  const response = await request.post(`${ACCOUNTS_URL_PATH}login`, {
    data: {
      username,
      password: await prehashPassword(username, E2E_PASSWORD)
    }
  });
  expect(response.ok()).toBe(true);
}

export async function confirmationHeaders(
  request: APIRequestContext
): Promise<Record<string, string>> {
  const me = await request.get(`${ACCOUNTS_URL_PATH}me`);
  const { account }: AccountReply = await me.json();
  const response = await request.post(`${ACCOUNTS_URL_PATH}confirm`, {
    data: {
      password: await prehashPassword(account.username, E2E_PASSWORD)
    }
  });
  expect(response.ok()).toBe(true);
  const { confirmation } = await response.json();

  return {
    [CONFIRMATION_HEADER]: confirmation
  };
}

export async function confirmPassword(
  page: Page
): Promise<void> {
  const dialog = page.locator("studio-password");
  await dialog.getByRole("textbox", { name: "Password" }).fill(E2E_PASSWORD);
  await dialog.getByRole("button", { name: "Confirm" }).click();
}

export class SignInDialog {
  readonly root: Locator;
  readonly username: Locator;
  readonly password: Locator;
  readonly #page: Page;

  constructor(
    page: Page
  ) {
    this.#page = page;
    this.root = page.getByRole("dialog", { name: "Sign in" });
    this.username = page.getByLabel("Username");
    this.password = page.getByLabel("Password");
  }

  async register(
    username: string
  ): Promise<void> {
    await this.#button("Create an account").click();
    await this.#fill(username);
    await this.#button("Create account").click();
  }

  async #fill(
    username: string
  ): Promise<void> {
    await this.username.fill(username);
    await this.password.fill(E2E_PASSWORD);
  }

  #button(
    name: string
  ): Locator {
    return this.#page.getByRole("button", {
      name,
      exact: true
    });
  }
}

export class AccountBadge {
  readonly root: Locator;

  constructor(
    page: Page
  ) {
    this.root = page.locator("#studio-actions studio-account");
  }

  async openSettings(
    username: string
  ): Promise<void> {
    await this.root.getByRole("button", { name: username }).click();
  }
}

export class Roster {
  readonly tree: Locator;
  readonly openedEditors: Locator;

  constructor(
    page: Page
  ) {
    this.tree = page.locator("studio-users jolly-tree");
    this.openedEditors = page.getByRole("dialog", { name: "Opened editors" });
  }

  row(
    name: string | RegExp
  ): Locator {
    return this.tree.getByRole("treeitem", { name });
  }

  async choose(
    name: string | RegExp,
    ...items: string[]
  ): Promise<void> {
    await this.row(name).click({ button: "right" });
    for (const item of items) {
      await this.tree.page().getByRole("menuitem", {
        name: item,
        exact: true
      }).click();
    }
  }
}
