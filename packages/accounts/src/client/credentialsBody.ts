// Import Internal Dependencies
import { Username } from "../account/Username.ts";
import type { CredentialsBody } from "../http/routes.schema.ts";
import { InvalidPasswordError } from "../session/errors/InvalidPasswordError.ts";
import { prehashPassword } from "./prehashPassword.ts";

// CONSTANTS
export const MIN_PASSWORD_LENGTH = 8;

export async function credentialsBody(
  username: string,
  password: string
): Promise<CredentialsBody> {
  const parsed = Username.parse(username);

  return {
    username: parsed.value,
    password: await prehashPassword(parsed, password)
  };
}

export async function newCredentialsBody(
  username: string,
  password: string
): Promise<CredentialsBody> {
  if ([...password].length < MIN_PASSWORD_LENGTH) {
    throw new InvalidPasswordError(
      `a password has at least ${MIN_PASSWORD_LENGTH} characters`
    );
  }

  return credentialsBody(username, password);
}
