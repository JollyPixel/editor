// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  REQUESTER,
  ROLES,
  createDatabase,
  credentials
} from "../helpers/RealmHarness.ts";
import {
  Accounts,
  AccountsThrottledError,
  InvalidCredentialsError,
  type AccountsThrottleOptions
} from "#src/node.ts";

// CONSTANTS
const kAlice = credentials("Alice");
const kWrong = credentials("Alice", { password: "w".repeat(43) });

async function claimedAccounts(
  throttle: AccountsThrottleOptions
): Promise<Accounts> {
  const accounts = new Accounts({
    database: createDatabase(),
    throttle
  });
  await accounts.createOwner(kAlice);

  return accounts;
}

function from(
  host: number
) {
  return at(`198.51.100.${host}`);
}

function at(
  address: string
) {
  return {
    ...REQUESTER,
    address
  };
}

describe("AccountsThrottle", () => {
  test("counts parallel logins before checking any password", async() => {
    using accounts = await claimedAccounts({ attempts: 3 });

    const outcomes = await Promise.allSettled(
      Array.from({ length: 12 }, () => accounts.login(kWrong, REQUESTER))
    );
    const reasons = outcomes.map((outcome) => (outcome.status === "rejected" ? outcome.reason : null));

    assert.equal(reasons.filter((reason) => reason instanceof InvalidCredentialsError).length, 3);
    assert.equal(reasons.filter((reason) => reason instanceof AccountsThrottledError).length, 9);
  });

  test("does not let one address lock a username out", async() => {
    using accounts = await claimedAccounts({
      attempts: 1,
      usernameAttempts: 3
    });

    await accounts.login(kAlice, from(1));
    await assert.rejects(accounts.login(kWrong, from(1)), InvalidCredentialsError);
    for (let attempt = 0; attempt < 3; attempt++) {
      await assert.rejects(accounts.login(kWrong, from(1)), AccountsThrottledError);
    }
    await assert.rejects(accounts.login(kWrong, from(2)), InvalidCredentialsError);
  });

  test("counts the addresses of one IPv6 /64 as one client", async() => {
    using accounts = await claimedAccounts({
      attempts: 1,
      registrations: 1
    });
    const realm = accounts.realm("project", { roles: ROLES });

    await assert.rejects(accounts.login(kWrong, at("2001:db8:0:1::1")), InvalidCredentialsError);
    await assert.rejects(accounts.login(kWrong, at("2001:db8:0:1:a:b:c:d")), AccountsThrottledError);
    await assert.rejects(accounts.login(kWrong, at("2001:db8:0:2::1")), InvalidCredentialsError);

    await realm.register(credentials("Bob"), at("2001:db8:0:1::1"));
    await assert.rejects(
      realm.register(credentials("Carol"), at("2001:db8:0:1::2")),
      AccountsThrottledError
    );
  });

  test("throttles a username across addresses until a login succeeds", async() => {
    using accounts = await claimedAccounts({ usernameAttempts: 2 });

    await assert.rejects(accounts.login(kWrong, from(1)), InvalidCredentialsError);
    await accounts.login(kAlice, from(1));
    await assert.rejects(accounts.login(kWrong, from(2)), InvalidCredentialsError);
    await assert.rejects(accounts.login(kWrong, from(3)), InvalidCredentialsError);
    await assert.rejects(accounts.login(kAlice, from(4)), AccountsThrottledError);
  });

  test("throttles registrations from one address", async() => {
    using accounts = await claimedAccounts({ registrations: 1 });
    const realm = accounts.realm("project", { roles: ROLES });

    await realm.register(credentials("Bob"), from(1));
    await assert.rejects(realm.register(credentials("Carol"), from(1)), AccountsThrottledError);
    assert.equal(accounts.named("Carol"), null);
    await realm.register(credentials("Carol"), from(2));
  });
});
