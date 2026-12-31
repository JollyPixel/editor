// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  confirmed,
  neverAsked,
  OTHER_REALM,
  REALM,
  RealmHarness,
  name
} from "../helpers/RealmHarness.ts";
import { Membership } from "#src/realm/Membership.ts";

function assertRefused(
  h: RealmHarness,
  commands: Iterable<() => unknown>,
  message: string
): void {
  const before = [h.roster, h.requests, h.database.accounts.size];
  for (const command of commands) {
    assert.throws(command, {
      name: "AccountChangeRefusedError",
      message
    }, String(command));
  }
  assert.deepEqual([h.roster, h.requests, h.database.accounts.size], before);
  assert.deepEqual([h.changes, h.revoked, h.activity], [0, [], []]);
}

describe("MemberDirectory commands", () => {
  test("assigns a role in its realm only, revoking the member, its links and its agents there", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;
    h.enroll(Membership.active(OTHER_REALM, bob, "spectator"));
    const { link, agent } = h.issue(bob);
    h.issue(bob, OTHER_REALM);

    const member = h.members.assignRole(alice, name("BOB"), "admin", confirmed);

    assert.deepEqual([member.id, member.role], [bob, "admin"]);
    assert.deepEqual(h.roster, ["Alice:admin", "Bob:admin"]);
    assert.equal(h.membership(OTHER_REALM, bob)?.role, "spectator");
    assert.deepEqual(h.revoked, [bob, link, agent]);
    assert.equal(h.changes, 1);
    assert.deepEqual(h.activity, [
      {
        type: "role-changed",
        actorId: alice,
        accountId: bob,
        username: "Bob",
        from: "spectator",
        to: "admin"
      }
    ]);
    assert.equal(h.members.assignRole(bob, name("bob"), "member", confirmed).role, "member");
  });

  test("approves a request with the role an admin picks, denies another and keeps its account", () => {
    using h = new RealmHarness(["Alice"], { requests: ["Bob", "Carol"] });
    const [alice, bob, carol] = h.ids;

    assert.equal(h.members.approve(alice, name("bob"), "member", confirmed).role, "member");
    h.members.deny(alice, name("carol"));

    assert.deepEqual([h.roster, h.requests], [["Alice:admin", "Bob:member"], []]);
    assert.equal(h.database.accounts.byId(carol)?.username, "Carol");
    assert.deepEqual([h.changes, h.revoked], [2, []]);
    assert.deepEqual(h.activity, [
      {
        type: "approved",
        actorId: alice,
        accountId: bob,
        username: "Bob",
        role: "member"
      },
      {
        type: "denied",
        actorId: alice,
        accountId: carol,
        username: "Carol"
      }
    ]);
  });

  test("invites an outsider or a pending request with a role", () => {
    using h = new RealmHarness(["Alice"], { requests: ["Carol"] });
    using other = new RealmHarness(["Bob"], {
      database: h.database,
      realmId: OTHER_REALM
    });
    const [alice, carol, bob] = other.ids;

    assert.equal(h.realm.invite(alice, "bob", "member", confirmed).role, "member");
    assert.equal(h.realm.invite(alice, "carol", "admin", confirmed).role, "admin");

    assert.deepEqual(h.roster, ["Alice:admin", "Carol:admin", "Bob:member"]);
    assert.deepEqual([h.changes, h.requests], [2, []]);
    assert.deepEqual(
      h.activity.map((entry) => [entry.type, "accountId" in entry && entry.accountId]),
      [["invited", bob], ["invited", carol]]
    );
  });

  test("removes a member with its links and agents, in its realm only", () => {
    using h = new RealmHarness(["Alice", "Bob", "Carol"]);
    const [alice, bob, carol] = h.ids;
    const elsewhere = Membership.active(OTHER_REALM, bob, "member");
    h.enroll(elsewhere);
    const { link, agent } = h.issue(bob);
    h.issue(bob, OTHER_REALM);
    h.issue(carol);

    assert.equal(h.members.remove(alice, name("bob")).id, bob);

    assert.deepEqual(h.roster, ["Alice:admin", "Carol:spectator"]);
    assert.equal(h.membership(REALM, bob), null);
    assert.deepEqual(h.membership(OTHER_REALM, bob), elsewhere);
    assert.deepEqual(h.database.issuedBy(bob), {
      shareLinkIds: [`${OTHER_REALM}-${bob}`],
      agentTokenIds: [`${OTHER_REALM}-${bob}`]
    });
    assert.equal(h.database.issuedBy(carol).shareLinkIds.length, 1);
    assert.equal(h.database.issuedBy(carol).agentTokenIds.length, 1);
    assert.deepEqual(h.revoked, [bob, link, agent]);
    assert.deepEqual(h.activity.map(({ type }) => type), ["removed"]);
    assert.equal(h.changes, 1);
  });

  test("lets the owner delete an account everywhere, revoking all it issued", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;
    h.enroll(Membership.active(OTHER_REALM, bob, "member"));
    const home = h.issue(bob);
    const other = h.issue(bob, OTHER_REALM);

    assert.equal(h.members.deleteAccount(alice, name("bob"), confirmed).id, bob);

    assert.equal(h.database.accounts.byId(bob), null);
    assert.equal(h.membership(OTHER_REALM, bob), null);
    assert.deepEqual(
      h.revoked.toSorted(),
      [bob, home.link, home.agent, other.link, other.agent].toSorted()
    );
    assert.deepEqual(h.activity.map(({ type }) => type), ["deleted"]);
    assert.equal(h.changes, 1);
  });

  test("transfers ownership, keeping the former owner admin of every known and open realm", () => {
    using h = new RealmHarness(["Alice", "Bob"], { openRealmIds: () => ["open"] });
    const [alice, bob] = h.ids;
    h.enroll(Membership.active(OTHER_REALM, bob, "member"));
    const issued = [h.issue(bob), h.issue(bob, OTHER_REALM)];

    const owner = h.members.transferOwnership(alice, name("bob"), confirmed);

    assert.deepEqual([owner.id, owner.owner], [bob, true]);
    assert.deepEqual(
      Array.from(h.members, (member) => [member.username, member.role, member.owner]),
      [["Alice", "admin", false], ["Bob", "admin", true]]
    );
    for (const realmId of [REALM, OTHER_REALM, "open"]) {
      assert.deepEqual(h.membership(realmId, alice), Membership.active(realmId, alice, "admin"));
    }
    assert.deepEqual(
      h.revoked.toSorted(),
      [bob, ...issued.flatMap(({ link, agent }) => [link, agent])].toSorted()
    );
    assert.deepEqual(h.activity.map(({ type }) => type), ["owner-transferred"]);
    assert.equal(h.changes, 1);
  });
});

describe("MemberDirectory refusals", () => {
  test("refuses an actor that is not an admin of the realm, before telling whether the target exists", () => {
    using h = new RealmHarness(["Alice", "Bob", "Carol"], { requests: ["Dave"] });
    const [, bob] = h.ids;
    h.enroll(Membership.active(OTHER_REALM, bob, "admin"));

    for (const actor of [bob, "nobody"]) {
      assertRefused(h, [
        () => h.members.assignRole(actor, name("carol"), "member", neverAsked),
        () => h.members.remove(actor, name("carol")),
        () => h.members.approve(actor, name("dave"), "member", neverAsked),
        () => h.members.deny(actor, name("dave")),
        () => h.members.approve(actor, name("nobody"), "member", neverAsked),
        () => h.members.deny(actor, name("nobody")),
        () => h.members.invite(actor, name("nobody"), "member", neverAsked)
      ], "only an admin manages accounts");
    }
  });

  test("leaves ownership and account deletion to the owner, even against another admin", () => {
    using h = new RealmHarness(["Alice", "Bob", "Carol"]);
    const [, bob] = h.ids;
    h.enroll(Membership.active(REALM, bob, "admin"));

    assertRefused(h, [
      () => h.members.transferOwnership(bob, name("carol"), neverAsked)
    ], "only the owner transfers ownership");
    assertRefused(h, [
      () => h.members.deleteAccount(bob, name("carol"), neverAsked)
    ], "only the owner deletes accounts");
  });

  test("protects the owner from every command, its own included", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;
    h.enroll(Membership.active(REALM, bob, "admin"));

    assertRefused(h, [
      () => h.members.assignRole(alice, name("alice"), "member", neverAsked),
      () => h.members.assignRole(bob, name("alice"), "member", neverAsked),
      () => h.members.remove(bob, name("alice")),
      () => h.members.invite(bob, name("alice"), "member", neverAsked),
      () => h.members.deleteAccount(alice, name("alice"), neverAsked),
      () => h.members.transferOwnership(alice, name("alice"), neverAsked)
    ], "\"Alice\" is the owner");
  });

  test("refuses a role the realm does not declare", () => {
    using h = new RealmHarness(["Alice", "Bob"], { requests: ["Carol"] });
    const [alice] = h.ids;

    assertRefused(h, [
      () => h.members.assignRole(alice, name("bob"), "editor", neverAsked),
      () => h.members.approve(alice, name("carol"), "editor", neverAsked),
      () => h.members.invite(alice, name("carol"), "editor", neverAsked)
    ], "\"editor\" is not a role");
  });

  test("manages members, requests and outsiders each by their own commands", () => {
    using h = new RealmHarness(["Alice", "Bob"], { requests: ["Carol"] });
    using _other = new RealmHarness(["Dave"], {
      database: h.database,
      realmId: OTHER_REALM
    });
    const [alice] = h.ids;

    for (const username of ["carol", "dave", "nobody"]) {
      assertRefused(h, [
        () => h.members.assignRole(alice, name(username), "member", neverAsked),
        () => h.members.remove(alice, name(username)),
        () => h.members.transferOwnership(alice, name(username), neverAsked)
      ], `no member is named "${username}"`);
    }
    for (const username of ["alice", "bob", "dave", "nobody"]) {
      assertRefused(h, [
        () => h.members.approve(alice, name(username), "member", neverAsked),
        () => h.members.deny(alice, name(username))
      ], `no access request is named "${username}"`);
    }
    assertRefused(h, [
      () => h.members.invite(alice, name("bob"), "member", neverAsked)
    ], "\"bob\" is already a member");
    assertRefused(h, [
      () => h.members.invite(alice, name("nobody"), "member", neverAsked),
      () => h.members.deleteAccount(alice, name("nobody"), neverAsked)
    ], "no account is named \"nobody\"");
  });
});
