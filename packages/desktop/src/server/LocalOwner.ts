// Import Third-party Dependencies
import { newCredentialsBody } from "@jolly-pixel/accounts";
import type { Accounts } from "@jolly-pixel/accounts/node";

export class LocalOwner {
  #accounts: Accounts;

  constructor(
    accounts: Accounts
  ) {
    this.#accounts = accounts;
  }

  sessionCookie(): string | null {
    const owner = this.#accounts.owner();

    return owner === null ? null : this.#open(owner.id);
  }

  async create(
    username: string,
    password: string
  ): Promise<string> {
    const owner = await this.#accounts.createOwner(
      await newCredentialsBody(username, password)
    );

    return this.#open(owner.id);
  }

  #open(
    accountId: string
  ): string {
    return this.#accounts.openSession(accountId, false).cookie;
  }
}
