// Import Node.js Dependencies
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
  RealmHarness,
  credentials
} from "../helpers/RealmHarness.ts";
import { Membership } from "#src/realm/Membership.ts";
import {
  AccessRequestsFullError,
  AccountChangeRefusedError,
  AccountPendingError,
  AccountRoles,
  InvalidMasterPasswordError,
  InvitationRequiredError,
  MasterPasswordRequiredError,
  MembershipRequiredError,
  UsernameTakenError
} from "#src/node.ts";

function register(
  h: RealmHarness,
  username: string,
  masterPassword?: string
) {
  return h.realm.register(credentials(username, { masterPassword }), REQUESTER);
}

describe("MemberDirectory.register", () => {
  test("makes the first account the admin owner under any policy, without a membership", async() => {
    using h = new RealmHarness([], { join: "invite" });

    const alice = await register(h, "Alice");

    assert.ok(alice.status === "active");
    assert.deepEqual([alice.account.role, alice.account.owner], ["admin", true]);
    assert.equal(h.membership(REALM, alice.account.id), null);
    await assert.rejects(register(h, "Bob"), InvitationRequiredError);
    assert.equal(h.database.accounts.size, 1);
  });

  test("keeps a registration pending by default, until requests reach their limit", async() => {
    using h = new RealmHarness(["Alice"], { maxRequests: 1 });
    using _other = new RealmHarness([], {
      database: h.database,
      realmId: OTHER_REALM,
      requests: ["Dave"]
    });

    const bob = await register(h, "Bob");

    assert.equal(h.realm.joinMode, "request");
    assert.equal(bob.status, "pending");
    assert.deepEqual([h.roster, h.requests], [["Alice:admin"], ["Bob"]]);
    const [{ id }] = h.members.requests();
    assert.deepEqual(h.activity, [
      {
        type: "registered",
        actorId: id,
        accountId: id,
        username: "Bob",
        pending: true
      }
    ]);
    assert.equal(h.changes, 1);
    await assert.rejects(register(h, "Carol"), AccessRequestsFullError);
    assert.equal(h.database.accounts.size, 3);
  });

  test("admits newcomers with the default role once the policy is open, under a free username", async() => {
    using h = new RealmHarness(["Alice"], { realmId: OTHER_REALM });

    h.realm.replaceJoin("open");
    const bob = await register(h, "Bob");

    assert.equal(h.realm.joinMode, "open");
    assert.equal(bob.status, "active");
    assert.deepEqual(h.roster, ["Alice:admin", "Bob:spectator"]);
    await assert.rejects(register(h, "aLICE"), UsernameTakenError);
    assert.equal(h.database.accounts.size, 2);
  });

  test("asks the master password of the first account only", async() => {
    using h = new RealmHarness([], { masterPassword: "open sesame" });

    await assert.rejects(register(h, "Mallory"), MasterPasswordRequiredError);
    await assert.rejects(register(h, "Mallory", "guess"), InvalidMasterPasswordError);
    const statuses: string[] = [];
    for (const [username, secret] of [
      ["Alice", "open sesame"],
      ["Bob", undefined],
      ["Carol", "open sesame"],
      ["Dave", "guess"]
    ] as const) {
      statuses.push((await register(h, username, secret)).status);
    }

    assert.deepEqual(statuses, ["active", "pending", "pending", "pending"]);
  });
});

describe("MemberDirectory.join", () => {
  test("enters a signed-in account the way the realm admits newcomers, once", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;

    for (const [join, status] of [["open", "active"], ["request", "pending"]] as const) {
      using other = new RealmHarness([], {
        database: h.database,
        realmId: join,
        join
      });

      const joined = other.realm.join(bob);

      assert.equal(joined.status, status);
      assert.deepEqual(other.realm.join(bob), joined);
      assert.equal(other.realm.join(alice).status, "active");
      assert.throws(() => other.realm.join("nobody"), AccountChangeRefusedError);
      assert.deepEqual(other.activity, [
        {
          type: "joined",
          actorId: bob,
          accountId: bob,
          username: "Bob",
          pending: status === "pending"
        }
      ]);
    }
    using invited = new RealmHarness([], {
      database: h.database,
      realmId: "invite",
      join: "invite"
    });
    assert.throws(() => invited.realm.join(bob), InvitationRequiredError);
  });
});

describe("MemberDirectory.admit", () => {
  test("admits the owner and active members, and refuses a request or an outsider", () => {
    using h = new RealmHarness(["Alice", "Bob"], { requests: ["Carol"] });
    const [alice, bob, carol] = h.ids;
    using other = new RealmHarness([], {
      database: h.database,
      realmId: OTHER_REALM
    });

    assert.equal(h.realm.admit(alice).role, "admin");
    assert.equal(other.realm.admit(alice).role, "admin");
    assert.equal(h.realm.admit(bob).role, "spectator");
    assert.throws(() => h.realm.admit(carol), AccountPendingError);
    assert.throws(() => other.realm.admit(bob), MembershipRequiredError);
  });
});

describe("MemberDirectory.replaceRoles", () => {
  test("moves the holders of a renamed role in its realm, revoking them and all they issued", () => {
    using h = new RealmHarness(["Alice", "Bob"], { requests: ["Carol"] });
    const [, bob, carol] = h.ids;
    h.enroll(Membership.active(OTHER_REALM, bob, "spectator"));
    const { link, agent } = h.issue(bob);
    h.issue(bob, OTHER_REALM);

    h.realm.replaceRoles(
      new AccountRoles({
        roles: ["member", "viewer"],
        defaultRole: "viewer"
      }),
      new Map([["spectator", "viewer"]])
    );

    assert.deepEqual([...h.realm.roles], ["admin", "member", "viewer"]);
    assert.deepEqual(h.realm.holders("viewer"), [bob, carol]);
    assert.deepEqual(h.realm.holders("spectator"), []);
    assert.deepEqual([h.roster, h.requests], [["Alice:admin", "Bob:viewer"], ["Carol"]]);
    assert.equal(h.membership(OTHER_REALM, bob)?.role, "spectator");
    assert.deepEqual(h.revoked, [bob, link, agent, carol]);

    h.revoked.length = 0;
    h.realm.revokeHolders("viewer");
    assert.deepEqual(h.revoked, [bob, link, agent, carol]);
    assert.equal(h.changes, 1);
  });

  test("reads a role that is no longer declared as the default role", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [, bob] = h.ids;

    h.realm.replaceRoles(new AccountRoles({
      roles: ["editor", "viewer"],
      defaultRole: "viewer"
    }));

    assert.equal(h.realm.member(bob)?.role, "viewer");
    assert.deepEqual(h.realm.holders("spectator"), [bob]);
    assert.deepEqual([h.changes, h.revoked], [1, []]);
  });

  test("refuses a rename from a declared role or to an undeclared one", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const roles = new AccountRoles({
      roles: ["member", "spectator"],
      defaultRole: "member"
    });

    for (const rename of [["spectator", "member"], ["editor", "viewer"]] as const) {
      assert.throws(
        () => h.realm.replaceRoles(roles, new Map([rename])),
        AccountChangeRefusedError
      );
    }
    assert.deepEqual(h.roster, ["Alice:admin", "Bob:spectator"]);
    assert.equal(h.realm.roles.defaultRole, "spectator");
  });
});
