// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  REALM,
  REQUESTER,
  ROLES,
  createDatabase,
  credentials
} from "../helpers/RealmHarness.ts";
import {
  AccountChangeRefusedError,
  Accounts,
  AccountsThrottledError,
  ConfirmationRequiredError,
  InvalidCredentialsError
} from "#src/node.ts";

// CONSTANTS
const kAlice = credentials("Alice");

describe("PasswordConfirmations", () => {
  test("gives a confirmation for the password, good once and for its account only", async() => {
    using accounts = new Accounts({ database: createDatabase() });
    const alice = await accounts.createOwner(kAlice);
    const bob = await accounts.provision("Bob");
    const confirmation = await accounts.confirmPassword(alice.id, kAlice, REQUESTER);

    assert.throws(() => accounts.redeemConfirmation(alice.id), ConfirmationRequiredError);
    assert.throws(() => accounts.redeemConfirmation(alice.id, "guess"), ConfirmationRequiredError);
    accounts.redeemConfirmation(alice.id, confirmation);
    assert.throws(() => accounts.redeemConfirmation(alice.id, confirmation), ConfirmationRequiredError);

    accounts.redeemConfirmation(bob.id);
    await assert.rejects(accounts.confirmPassword(bob.id, kAlice, REQUESTER), InvalidCredentialsError);
    await assert.rejects(accounts.confirmPassword("nobody", kAlice, REQUESTER), AccountChangeRefusedError);
  });

  test("refuses the confirmation of another account", async() => {
    using accounts = new Accounts({ database: createDatabase() });
    const realm = accounts.realm(REALM, { roles: ROLES, join: "open" });
    const alice = await accounts.createOwner(kAlice);
    await realm.register(credentials("Bob"), REQUESTER);
    const bob = accounts.named("Bob");
    assert.ok(bob);
    const confirmation = await accounts.confirmPassword(bob.id, credentials("Bob"), REQUESTER);

    assert.throws(() => accounts.redeemConfirmation(alice.id, confirmation), ConfirmationRequiredError);
    accounts.redeemConfirmation(bob.id, confirmation);
  });

  test("expires after a minute", async(t) => {
    using accounts = new Accounts({ database: createDatabase() });
    const alice = await accounts.createOwner(kAlice);
    const confirmation = await accounts.confirmPassword(alice.id, kAlice, REQUESTER);

    t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 60_000 });

    assert.throws(() => accounts.redeemConfirmation(alice.id, confirmation), ConfirmationRequiredError);
  });

  test("counts wrong passwords with the failed sign-ins", async() => {
    using accounts = new Accounts({
      database: createDatabase(),
      throttle: { attempts: 1 }
    });
    const alice = await accounts.createOwner(kAlice);
    const wrong = { password: "w".repeat(43) };

    await assert.rejects(accounts.confirmPassword(alice.id, wrong, REQUESTER), InvalidCredentialsError);
    await assert.rejects(accounts.confirmPassword(alice.id, kAlice, REQUESTER), AccountsThrottledError);
    await assert.rejects(accounts.login(kAlice, REQUESTER), AccountsThrottledError);
  });
});
