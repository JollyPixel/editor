// Import Internal Dependencies
import type { AccountsErrorCode } from "../account/errors/AccountsError.ts";
import { ConfirmationDeclinedError } from "./errors/ConfirmationDeclinedError.ts";

// CONSTANTS
const kConfirmationRequired: AccountsErrorCode = "confirmation-required";

export type ConfirmPassword = () => Promise<string | null>;

export async function withConfirmation<TResult>(
  attempt: (confirmation?: string) => Promise<TResult>,
  confirm?: ConfirmPassword
): Promise<TResult> {
  try {
    return await attempt();
  }
  catch (error) {
    const required = error instanceof Error &&
      "code" in error &&
      error.code === kConfirmationRequired;
    if (!required || confirm === undefined) {
      throw error;
    }
  }

  const confirmation = await confirm();
  if (confirmation === null) {
    throw new ConfirmationDeclinedError();
  }

  return attempt(confirmation);
}
