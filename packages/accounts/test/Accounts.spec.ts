// Import Node.js Dependencies
import { createHook } from "node:async_hooks";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  OTHER_REALM,
  REALM,
  REQUESTER,
  ROLES,
  RealmHarness,
  cookieHeaders,
  createDatabase,
  credentials
} from "./helpers/RealmHarness.ts";
import { solidPng } from "./helpers/solidPng.ts";
import { Membership } from "#src/realm/Membership.ts";
import { InvalidAvatarError } from "#src/index.ts";
import {
  AccountChangeRefusedError,
  Accounts,
  InvalidCredentialsError,
  InvalidMasterPasswordError,
  MasterPasswordRequiredError,
  ServerClaimedError,
  UsernameTakenError
} from "#src/node.ts";

// CONSTANTS
const kSecret = "open sesame";
const kAlice = credentials("Alice");

function createAccounts(
  masterPassword?: string
): Accounts {
  return new Accounts({
    database: createDatabase(),
    masterPassword
  });
}

describe("Accounts ownership", () => {
  test("claims the server with its master password, once, and signs the owner in", async() => {
    using accounts = createAccounts(kSecret);

    await assert.rejects(accounts.claim(kAlice, REQUESTER), MasterPasswordRequiredError);
    await assert.rejects(
      accounts.claim({ ...kAlice, masterPassword: "guess" }, REQUESTER),
      InvalidMasterPasswordError
    );
    assert.deepEqual([accounts.claimed, accounts.owner()], [false, null]);

    const { account, cookie } = await accounts.claim({ ...kAlice, masterPassword: kSecret }, REQUESTER);

    assert.deepEqual([account.username, account.owner, accounts.claimed], ["Alice", true, true]);
    assert.deepEqual(accounts.owner(), account);
    assert.deepEqual(accounts.signedIn(cookieHeaders(cookie)), account);
    const bob = credentials("Bob", { masterPassword: kSecret });
    await assert.rejects(accounts.claim(bob, REQUESTER), ServerClaimedError);
    await assert.rejects(accounts.createOwner(bob), ServerClaimedError);
    assert.equal(accounts.named("Bob"), null);
  });

  test("creates the owner without the master password, a single one under parallel calls", async() => {
    using accounts = createAccounts(kSecret);

    const outcomes = await Promise.allSettled([
      accounts.createOwner(kAlice),
      accounts.createOwner(credentials("Bob"))
    ]);
    const created = outcomes.find((outcome) => outcome.status === "fulfilled");
    const refused = outcomes.find((outcome) => outcome.status === "rejected");

    assert.ok(refused?.reason instanceof ServerClaimedError);
    assert.equal(created?.value.owner, true);
    assert.deepEqual(accounts.owner(), created.value);
  });

  test("refuses an empty master password", () => {
    assert.throws(() => createAccounts(""), RangeError);
  });
});

describe("Accounts sign-in", () => {
  test("signs in under any casing, and refuses a wrong password and an unknown username alike", async() => {
    using accounts = createAccounts();
    const owner = await accounts.createOwner(kAlice);

    const { account, cookie } = await accounts.login(credentials("aLICE"), REQUESTER);

    assert.deepEqual(account, {
      id: owner.id,
      username: "Alice",
      owner: true,
      avatar: undefined
    });
    assert.deepEqual(accounts.signedIn(cookieHeaders(cookie)), account);
    for (const refused of [
      credentials("Alice", { password: "w".repeat(43) }),
      credentials("Nobody")
    ]) {
      await assert.rejects(accounts.login(refused, REQUESTER), InvalidCredentialsError);
    }
    await assert.rejects(
      accounts.login(credentials("Alice", { password: "too short" }), REQUESTER),
      { code: "invalid-password" }
    );
  });

  test("provisions an account that no password opens, once the server has an owner", async() => {
    using accounts = createAccounts();
    await assert.rejects(accounts.provision("Bob"), AccountChangeRefusedError);
    assert.equal(accounts.named("Bob"), null);
    const alice = await accounts.createOwner(kAlice);

    const bob = await accounts.provision("Bob");

    assert.equal(bob.owner, false);
    assert.deepEqual(accounts.named("BOB"), bob);
    assert.deepEqual(
      [alice.id, bob.id, "nobody"].map((id) => accounts.hasPassword(id)),
      [true, false, false]
    );
    await assert.rejects(accounts.login(credentials("Bob"), REQUESTER), InvalidCredentialsError);
    await assert.rejects(accounts.provision("aLICE"), UsernameTakenError);
    assert.throws(() => accounts.openSession("nobody", false), AccountChangeRefusedError);
  });
});

describe("Accounts password hashes", () => {
  test("run two at once unless configured otherwise", async() => {
    for (const [maxConcurrentHashes, expected] of [[undefined, 2], [1, 1]]) {
      using accounts = new Accounts({
        database: createDatabase(),
        maxConcurrentHashes
      });
      const running = new Set<number>();
      let peak = 0;
      const hook = createHook({
        init(id, type) {
          if (type === "SCRYPTREQUEST") {
            running.add(id);
            peak = Math.max(peak, running.size);
          }
        },
        before: (id) => running.delete(id)
      }).enable();

      await Promise.allSettled(
        Array.from({ length: 4 }, () => accounts.login(kAlice, REQUESTER))
      );
      hook.disable();

      assert.equal(peak, expected);
    }
  });
});

describe("Accounts realms", () => {
  test("opens each realm once until it is disposed, and forgets only a closed one", () => {
    using accounts = createAccounts();
    const realm = accounts.realm(REALM, { roles: ROLES });
    accounts.realm(OTHER_REALM, { roles: ROLES });

    assert.throws(() => accounts.realm(REALM, { roles: ROLES }), /already open/);
    assert.throws(() => accounts.forgetRealm(REALM), /is open/);
    realm[Symbol.dispose]();

    accounts.forgetRealm(REALM);
    assert.equal(accounts.realm(REALM, { roles: ROLES }).id, REALM);
  });

  test("drops what a forgotten realm holds, leaving the accounts and the other realms", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [, bob] = h.ids;
    h.enroll(Membership.request(OTHER_REALM, bob, "member"));
    h.issue(bob);
    h.issue(bob, OTHER_REALM);
    using accounts = new Accounts({ database: h.database });
    const home = {
      realmId: REALM,
      role: "spectator",
      pending: false
    };
    const other = {
      realmId: OTHER_REALM,
      role: "member",
      pending: true
    };
    assert.deepEqual(accounts.memberships(bob), [home, other]);

    accounts.forgetRealm(REALM);

    assert.deepEqual(accounts.memberships(bob), [other]);
    assert.deepEqual(h.database.issuedBy(bob), {
      shareLinkIds: [`${OTHER_REALM}-${bob}`],
      agentTokenIds: [`${OTHER_REALM}-${bob}`]
    });
    assert.equal(accounts.account(bob)?.username, "Bob");
  });
});

describe("Accounts profiles", () => {
  test("replaces an avatar, and refuses an undecodable image or an unknown account", async() => {
    using h = new RealmHarness(["Alice"]);
    const [alice] = h.ids;
    using accounts = new Accounts({ database: h.database });

    assert.equal(accounts.avatar(alice), null);
    await accounts.replaceAvatar(alice, await solidPng());
    const first = accounts.avatar(alice);
    const account = await accounts.replaceAvatar(alice, await solidPng(200, 100, "#0000ff"));
    const second = accounts.avatar(alice);

    assert.notEqual(second?.hash, first?.hash);
    assert.notDeepEqual(second?.bytes, first?.bytes);
    assert.equal(account.avatar, `/api/accounts/${alice}/avatar?v=${second?.hash}`);
    assert.deepEqual(
      [accounts.account(alice), accounts.named("alice"), accounts.owner()],
      [account, account, account]
    );
    await assert.rejects(accounts.replaceAvatar(alice, new Uint8Array([1])), InvalidAvatarError);
    await assert.rejects(accounts.replaceAvatar("nobody", await solidPng()), AccountChangeRefusedError);
    assert.deepEqual(accounts.avatar(alice), second);
  });

  test("keeps one overrides object per account and scope, until it is replaced with none", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;
    using accounts = new Accounts({ database: h.database });

    accounts.replacePreferences(alice, "studio", { theme: "dark" });
    accounts.replacePreferences(alice, "studio", { density: "compact" });
    accounts.replacePreferences(alice, "camera", { invertY: true });
    accounts.replacePreferences(bob, "studio", { theme: "light" });
    assert.deepEqual([...accounts.preferences(alice)], [
      ["camera", { invertY: true }],
      ["studio", { density: "compact" }]
    ]);

    accounts.replacePreferences(alice, "studio", {});
    assert.deepEqual([...accounts.preferences(alice).keys()], ["camera"]);
    assert.deepEqual([...accounts.preferences(bob).keys()], ["studio"]);
  });
});
