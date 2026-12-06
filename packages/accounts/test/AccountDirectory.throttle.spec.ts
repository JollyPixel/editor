// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ADDRESS,
  WRONG_PASSWORD,
  createDatabase,
  createDirectory,
  createMembers,
  databaseWith,
  name,
  registration
} from "./helpers/accounts.ts";
import { InvalidCredentialsError } from "#src/auth/errors/InvalidCredentialsError.ts";
import { AccountsThrottledError } from "#src/node.ts";
import type { AccountDirectory } from "#src/AccountDirectory.ts";

function wrongLogin(
  directory: AccountDirectory,
  address: string
): Promise<unknown> {
  return directory.login({
    username: name("Alice"),
    password: WRONG_PASSWORD
  }, address);
}

describe("AccountDirectory throttle", () => {
  test("counts parallel logins before checking any password", async() => {
    using database = databaseWith("Alice");
    const directory = createDirectory(database, {
      throttle: {
        attempts: 3
      }
    });

    const outcomes = await Promise.allSettled(
      Array.from({ length: 12 }, () => directory.login({
        username: name("Alice"),
        password: WRONG_PASSWORD
      }, ADDRESS))
    );
    const reasons = outcomes.map((outcome) => (outcome.status === "rejected" ? outcome.reason : null));

    assert.equal(reasons.filter((reason) => reason instanceof InvalidCredentialsError).length, 3);
    assert.equal(reasons.filter((reason) => reason instanceof AccountsThrottledError).length, 9);
  });

  test("does not let one address lock a username out", async() => {
    using database = databaseWith("Alice");
    const directory = createDirectory(database, {
      throttle: {
        attempts: 3,
        usernameAttempts: 10
      }
    });

    for (let attempt = 0; attempt < 3; attempt++) {
      await assert.rejects(wrongLogin(directory, ADDRESS), InvalidCredentialsError);
    }

    await assert.rejects(wrongLogin(directory, ADDRESS), AccountsThrottledError);
    await assert.rejects(wrongLogin(directory, "198.51.100.1"), InvalidCredentialsError);
  });

  test("throttles a username across addresses", async() => {
    using database = databaseWith("Alice");
    const directory = createDirectory(database, {
      throttle: {
        usernameAttempts: 2
      }
    });

    await assert.rejects(wrongLogin(directory, "198.51.100.1"), InvalidCredentialsError);
    await assert.rejects(wrongLogin(directory, "198.51.100.2"), InvalidCredentialsError);

    await assert.rejects(wrongLogin(directory, "198.51.100.3"), AccountsThrottledError);
  });

  test("throttles registrations from one address", async() => {
    using database = createDatabase();
    const members = createMembers(database, {
      join: "open",
      throttle: {
        registrations: 2
      }
    });

    await members.register(registration("Alice"), ADDRESS);
    await members.register(registration("Bob"), ADDRESS);
    await assert.rejects(
      members.register(registration("Carol"), ADDRESS),
      AccountsThrottledError
    );
    await members.register(registration("Carol"), "198.51.100.1");
    assert.equal(database.accounts.size, 3);
  });
});
