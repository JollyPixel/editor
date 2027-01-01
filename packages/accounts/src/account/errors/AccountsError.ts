// CONSTANTS
export const ACCOUNTS_ERROR_CODES = [
  "invalid-username",
  "invalid-password",
  "username-taken",
  "master-password-required",
  "invalid-master-password",
  "server-claimed",
  "account-pending",
  "access-requests-full",
  "invitation-required",
  "membership-required",
  "guests-refused",
  "guests-full",
  "invalid-credentials",
  "confirmation-required",
  "invalid-avatar",
  "throttled",
  "share-link-not-found",
  "share-link-refused",
  "agent-token-not-found",
  "agent-token-refused",
  "invitation-not-found",
  "invitation-refused"
] as const;

export type AccountsErrorCode = typeof ACCOUNTS_ERROR_CODES[number];

export class AccountsError extends Error {
  readonly code: AccountsErrorCode;

  constructor(
    code: AccountsErrorCode,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "AccountsError";
    this.code = code;
  }
}
