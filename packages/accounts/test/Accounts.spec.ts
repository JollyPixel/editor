// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ADDRESS,
  OTHER_REALM,
  PASSWORD,
  REALM,
  addMembership,
  createAccounts,
  createRealm,
  databaseWith,
  insertAgentToken,
  insertShareLink
} from "./helpers/accounts.ts";
import { Membership } from "#src/realm/Membership.ts";
import {
  AccountChangeRefusedError,
  InvalidCredentialsError,
  MasterPasswordRequiredError,
  ServerClaimedError,
  type Accounts,
  type Requester
} from "#src/node.ts";

// CONSTANTS
const kSecret = "open sesame";
const kRequester: Requester = {
  address: ADDRESS,
  secure: false,
  headers: {}
};

describe("Accounts.login", () => {
  test("signs an account in server-wide, whatever realm it belongs to", async() => {
    using accounts = createAccounts();
    const realm = createRealm(accounts, { join: "open" });
    await realm.register({ username: "Alice", password: PASSWORD.value }, kRequester);
    await realm.register({ username: "Bob", password: PASSWORD.value }, kRequester);

    const { account, cookie } = await accounts.login(
      {
        username: "bob",
        password: PASSWORD.value
      },
      kRequester
    );

    assert.deepEqual(
      [account.username, account.owner, "role" in account],
      ["Bob", false, false]
    );
    assert.deepEqual(
      accounts.signedIn({ cookie: cookie.split(";")[0] }),
      account
    );
  });
});

describe("Accounts.provision", () => {
  test("creates an account that no password opens, found by its username", async() => {
    using accounts = createAccounts();
    await accounts.createOwner({ username: "Alice", password: PASSWORD.value });

    const bob = await accounts.provision("Bob");

    assert.deepEqual(accounts.named("BOB"), bob);
    await assert.rejects(
      accounts.login({ username: "Bob", password: PASSWORD.value }, kRequester),
      InvalidCredentialsError
    );
  });

  test("refuses to create the first account, which claims the server", async() => {
    using accounts = createAccounts();

    await assert.rejects(accounts.provision("Bob"), AccountChangeRefusedError);
    assert.equal(accounts.named("Bob"), null);
  });
});

describe("Accounts.hasPassword", () => {
  test("tells an account registered with a password from a provisioned one", async() => {
    using accounts = createAccounts();
    const alice = await accounts.createOwner({ username: "Alice", password: PASSWORD.value });
    const bob = await accounts.provision("Bob");

    assert.equal(accounts.hasPassword(alice.id), true);
    assert.equal(accounts.hasPassword(bob.id), false);
    assert.equal(accounts.hasPassword("nobody"), false);
  });
});

describe("Accounts.realm", () => {
  test("opens each realm once until it is disposed", () => {
    using accounts = createAccounts();
    const realm = createRealm(accounts);
    createRealm(accounts, {}, OTHER_REALM);

    assert.throws(() => createRealm(accounts), Error);
    realm[Symbol.dispose]();

    assert.equal(createRealm(accounts).id, REALM);
  });
});

describe("Accounts.memberships", () => {
  test("lists an account's memberships in every realm, requests marked pending", async() => {
    using accounts = createAccounts();
    const home = createRealm(accounts, { join: "open" });
    const other = createRealm(accounts, { join: "request" }, OTHER_REALM);
    await home.register({ username: "Alice", password: PASSWORD.value }, kRequester);
    const bob = await home.register({ username: "Bob", password: PASSWORD.value }, kRequester);
    assert.ok(bob.status === "active");

    other.join(bob.account.id);

    assert.deepEqual(accounts.memberships(bob.account.id), [
      {
        realmId: REALM,
        role: "spectator",
        pending: false
      },
      {
        realmId: OTHER_REALM,
        role: "spectator",
        pending: true
      }
    ]);
  });
});

describe("Accounts.forgetRealm", () => {
  test("drops what the realm holds, leaving the accounts and the other realms", () => {
    const database = databaseWith("Alice", "Bob");
    const [, bob] = database.accounts;
    addMembership(database, Membership.active(OTHER_REALM, bob.id, "member"));
    for (const realmId of [REALM, OTHER_REALM]) {
      insertShareLink(database, realmId, bob.id);
      insertAgentToken(database, bob.id, realmId);
    }
    using accounts = createAccounts(database);

    accounts.forgetRealm(REALM);

    assert.deepEqual(
      accounts.memberships(bob.id).map((membership) => membership.realmId),
      [OTHER_REALM]
    );
    assert.deepEqual(database.issuedBy(bob.id), {
      shareLinkIds: [`link-of-${bob.id}-in-${OTHER_REALM}`],
      agentTokenIds: [`agent-of-${bob.id}-in-${OTHER_REALM}`]
    });
    assert.equal(accounts.account(bob.id)?.username, "Bob");
  });

  test("refuses to forget an open realm", () => {
    using accounts = createAccounts();
    createRealm(accounts);

    assert.throws(() => accounts.forgetRealm(REALM), /is open/);
  });
});

describe("Accounts.createOwner", () => {
  test("creates the owner without the master password, who then logs in with it", async() => {
    using accounts = createAccounts(undefined, { masterPassword: "secret" });

    const owner = await accounts.createOwner({ username: "Alice", password: PASSWORD.value });
    const { account } = await accounts.login(
      {
        username: "alice",
        password: PASSWORD.value
      },
      kRequester
    );

    assert.deepEqual([owner.username, owner.owner], ["Alice", true]);
    assert.deepEqual(accounts.owner(), owner);
    assert.deepEqual(account, owner);
  });

  test("refuses a second owner, whether the first was created or registered", async() => {
    for (const claim of [
      (accounts: Accounts) => accounts.createOwner({ username: "Alice", password: PASSWORD.value }),
      (accounts: Accounts) => createRealm(accounts).register(
        { username: "Alice", password: PASSWORD.value },
        kRequester
      )
    ]) {
      using accounts = createAccounts();
      await claim(accounts);

      await assert.rejects(
        accounts.createOwner({ username: "Bob", password: PASSWORD.value }),
        ServerClaimedError
      );
      assert.equal(accounts.owner()?.username, "Alice");
    }
  });
});

describe("Accounts.claim", () => {
  test("makes the first account give the master password, then signs the owner in", async() => {
    using accounts = createAccounts(undefined, { masterPassword: kSecret });

    await assert.rejects(
      accounts.claim({ username: "Mallory", password: PASSWORD.value }, kRequester),
      MasterPasswordRequiredError
    );
    const { account, cookie } = await accounts.claim(
      {
        username: "Alice",
        password: PASSWORD.value,
        masterPassword: kSecret
      },
      kRequester
    );

    assert.deepEqual([account.username, account.owner], ["Alice", true]);
    assert.deepEqual(accounts.owner(), account);
    assert.deepEqual(accounts.signedIn({ cookie: cookie.split(";")[0] }), account);
  });

  test("refuses once the server has an owner, even with the master password", async() => {
    using accounts = createAccounts(undefined, { masterPassword: kSecret });
    await accounts.createOwner({ username: "Alice", password: PASSWORD.value });

    await assert.rejects(
      accounts.claim(
        {
          username: "Bob",
          password: PASSWORD.value,
          masterPassword: kSecret
        },
        kRequester
      ),
      ServerClaimedError
    );
    assert.equal(accounts.owner()?.username, "Alice");
  });
});

describe("Accounts.openSession", () => {
  test("opens a session that signs the account in", async() => {
    using accounts = createAccounts();
    const owner = await accounts.createOwner({ username: "Alice", password: PASSWORD.value });

    const { cookie } = accounts.openSession(owner.id, false);

    assert.deepEqual(accounts.signedIn({ cookie: cookie.split(";")[0] }), owner);
  });

  test("refuses an unknown account", () => {
    using accounts = createAccounts();

    assert.throws(() => accounts.openSession("missing", false), AccountChangeRefusedError);
  });
});
