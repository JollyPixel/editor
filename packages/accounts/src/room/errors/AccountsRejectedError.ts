// Import Internal Dependencies
import type { AccountsErrorCode } from "../../account/errors/AccountsError.ts";

export class AccountsRejectedError extends Error {
  readonly code: AccountsErrorCode | null;

  constructor(
    reason: string,
    code: AccountsErrorCode | null = null
  ) {
    super(reason);
    this.name = "AccountsRejectedError";
    this.code = code;
  }
}
