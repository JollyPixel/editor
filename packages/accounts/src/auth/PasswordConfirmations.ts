// Import Internal Dependencies
import type { AccountDirectory } from "../AccountDirectory.ts";
import { Username } from "../account/Username.ts";
import { AccountChangeRefusedError } from "../account/errors/AccountChangeRefusedError.ts";
import type { PasswordDigest } from "../session/PasswordDigest.ts";
import { ConfirmationRequiredError } from "./errors/ConfirmationRequiredError.ts";
import { SecretToken } from "./SecretToken.ts";

// CONSTANTS
const kLifetimeMs = 60_000;

interface IssuedConfirmation {
  accountId: string;
  expiresAt: number;
}

export class PasswordConfirmations {
  #directory: AccountDirectory;
  #issued = new Map<string, IssuedConfirmation>();

  constructor(
    directory: AccountDirectory
  ) {
    this.#directory = directory;
  }

  async issue(
    accountId: string,
    password: PasswordDigest,
    address: string
  ): Promise<string> {
    const account = this.#directory.account(accountId);
    if (account === null) {
      throw new AccountChangeRefusedError(`no account has the id "${accountId}"`);
    }
    await this.#directory.login(
      {
        username: Username.parse(account.username),
        password
      },
      address
    );

    const now = Date.now();
    for (const [issued, { expiresAt }] of this.#issued) {
      if (expiresAt <= now) {
        this.#issued.delete(issued);
      }
    }
    const { value } = SecretToken.mint();
    this.#issued.set(value, {
      accountId,
      expiresAt: now + kLifetimeMs
    });

    return value;
  }

  redeem(
    accountId: string,
    confirmation = ""
  ): void {
    if (!this.#directory.database.accounts.hasPassword(accountId)) {
      return;
    }
    const issued = this.#issued.get(confirmation);
    if (
      issued === undefined ||
      issued.accountId !== accountId ||
      issued.expiresAt <= Date.now()
    ) {
      throw new ConfirmationRequiredError();
    }
    this.#issued.delete(confirmation);
  }
}
