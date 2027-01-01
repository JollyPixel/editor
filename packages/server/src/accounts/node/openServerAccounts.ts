// Import Node.js Dependencies
import { createHash } from "node:crypto";
import path from "node:path";

// Import Third-party Dependencies
import {
  Accounts,
  SessionCookie,
  type AccountsRealm,
  type AccountsThrottleOptions
} from "@jolly-pixel/accounts/node";
import type { Logger } from "@jolly-pixel/network";
import {
  databaseFiles,
  IN_MEMORY_LOCATION
} from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import {
  AccountsAccess,
  type AccountsPolicy
} from "./AccountsAccess.ts";
import type { Project } from "../../project/node/Project.ts";
import { MASTER_PASSWORD_ENV } from "../../server/node/ServerSettings.ts";

// CONSTANTS
const kDatabaseFile = "accounts.db";
const kMasterPasswordAdvisedLength = 12;
const kCookiePrefix = "jolly_session_";
export const ACCOUNTS_STATE_IGNORES = databaseFiles(kDatabaseFile);

export interface ServerAccountsOptions {
  /**
   * Keeps accounts in memory instead of the server state folder.
   * @default false
   */
  inMemory?: boolean;
  throttle?: AccountsThrottleOptions;
  /**
   * Secret the first account gives to register. Without it, anyone who
   * reaches the server first owns it.
   */
  masterPassword?: string;
  /**
   * Warned when the master password is short, or missing so that registration
   * is open, unless the accounts are in memory.
   */
  logger?: Logger;
}

export async function openServerAccounts(
  state: string,
  options: ServerAccountsOptions = {}
): Promise<Accounts> {
  const masterPassword = options.masterPassword === "" ?
    undefined :
    options.masterPassword;
  const logger = options.inMemory === true ? undefined : options.logger;
  if (masterPassword === undefined) {
    logger?.warn(
      `${MASTER_PASSWORD_ENV} is not set: anyone who reaches this server ` +
      "can register, and the first account owns it"
    );
  }
  else if (masterPassword.length < kMasterPasswordAdvisedLength) {
    logger?.warn(
      `${MASTER_PASSWORD_ENV} is easy to guess: use ` +
      `${kMasterPasswordAdvisedLength} characters or more`
    );
  }

  const digest = createHash("sha256")
    .update(path.resolve(state))
    .digest("hex");

  return Accounts.open({
    location: options.inMemory ?
      IN_MEMORY_LOCATION :
      path.join(state, kDatabaseFile),
    cookie: new SessionCookie({
      name: kCookiePrefix + digest.slice(0, 12)
    }),
    throttle: options.throttle,
    masterPassword
  });
}

export function openProjectRealm(
  accounts: Accounts,
  project: Project,
  policy: AccountsPolicy = {}
): AccountsRealm {
  return AccountsAccess
    .resolve(project.access, policy)
    .openRealm(accounts, project.id);
}
