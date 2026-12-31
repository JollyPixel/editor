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
  REQUESTER,
  RealmHarness,
  credentials,
  name
} from "../helpers/RealmHarness.ts";
import {
  INVITATION_LIFETIME_MS,
  InvitationNotFoundError,
  InvitationRefusedError
} from "#src/index.ts";
import {
  AccountRoles,
  InvitationRequiredError
} from "#src/node.ts";

function register(
  h: RealmHarness,
  username: string,
  invitation?: string
) {
  return h.realm.register(credentials(username, { invitation }), REQUESTER);
}

describe("Invitations", () => {
  test("lets only an admin create, list and revoke invitations", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    using other = new RealmHarness([], {
      database: h.database,
      realmId: OTHER_REALM
    });
    const [alice, bob] = h.ids;
    const { invitations } = h.realm;

    const { invitation, token } = invitations.create(alice, {
      role: "member",
      email: " Carol@Example.org "
    }, confirmed);

    assert.equal(invitation.email, "carol@example.org");
    assert.equal(invitation.expiresAt - invitation.createdAt, INVITATION_LIFETIME_MS);
    assert.deepEqual(invitations.pending(alice), [invitation]);
    for (const refused of [
      () => invitations.create(bob, { role: "member" }, neverAsked),
      () => invitations.pending(bob),
      () => invitations.revoke(bob, invitation.id),
      () => invitations.create(alice, { role: "wizard" }, neverAsked),
      () => invitations.create(alice, { role: "member", email: "nope" }, neverAsked)
    ]) {
      assert.throws(refused, InvitationRefusedError, String(refused));
    }
    assert.deepEqual(other.realm.invitations.pending(alice), []);
    assert.throws(() => other.realm.invitations.revoke(alice, invitation.id), InvitationNotFoundError);
    assert.throws(() => other.realm.invitation(token), InvitationNotFoundError);

    assert.deepEqual(invitations.revoke(alice, invitation.id), invitation);

    assert.deepEqual(invitations.pending(alice), []);
    assert.throws(() => h.realm.invitation(token), InvitationNotFoundError);
    assert.throws(() => invitations.revoke(alice, invitation.id), InvitationNotFoundError);
    assert.deepEqual(h.activity, ["created", "revoked"].map((change) => {
      return {
        type: `invitation-${change}`,
        actorId: alice,
        invitationId: invitation.id,
        role: "member"
      };
    }));
  });

  test("registers an invited account in an invite-only project with the invited role, once", async() => {
    using h = new RealmHarness(["Alice"], { join: "invite" });
    const [alice] = h.ids;
    const { token } = h.realm.invitations.create(alice, {
      role: "member",
      email: " "
    }, confirmed);

    await assert.rejects(register(h, "Carol"), InvitationRequiredError);
    const carol = await register(h, "Carol", token);

    assert.ok(carol.status === "active");
    assert.equal(carol.account.role, "member");
    assert.deepEqual(h.realm.invitations.pending(alice), []);
    await assert.rejects(register(h, "Dave", token), InvitationNotFoundError);
    assert.equal(h.database.accounts.size, 2);
    assert.deepEqual(h.activity.slice(1).map(({ type }) => type), ["registered", "invited"]);
    assert.deepEqual(h.activity[2], {
      type: "invited",
      actorId: alice,
      accountId: carol.account.id,
      username: "Carol",
      role: "member"
    });
  });

  test("redeems an email-bound invitation only for that address, approving a pending request", async() => {
    using h = new RealmHarness(["Alice"], { requests: ["Carol"] });
    const [alice, carol] = h.ids;
    const { token } = h.realm.invitations.create(alice, {
      role: "member",
      email: "carol@example.org"
    }, confirmed);

    await assert.rejects(register(h, "Dave", token), InvitationRefusedError);
    assert.throws(() => h.realm.redeem(token, carol, ["dave@example.org"]), InvitationRefusedError);
    assert.throws(() => h.realm.redeem(token, "nobody"), { name: "AccountChangeRefusedError" });
    assert.equal(h.realm.invitations.pending(alice).length, 1);
    assert.equal(h.realm.member(carol), null);

    assert.equal(h.realm.redeem(token, carol, ["CAROL@example.org"]).role, "member");
    assert.deepEqual([h.roster, h.requests], [["Alice:admin", "Carol:member"], []]);
    assert.equal(h.changes, 1);
    assert.equal(h.activity.at(-1)?.type, "invited");
  });

  test("keeps an active member's role without spending the invitation", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;
    const { token } = h.realm.invitations.create(alice, { role: "member" }, confirmed);

    assert.equal(h.realm.redeem(token, bob).role, "spectator");
    assert.equal(h.realm.redeem(token, alice).owner, true);
    assert.equal(h.realm.invitations.pending(alice).length, 1);
    assert.equal(h.changes, 0);
  });

  test("stops the invitations of an admin who is demoted or removed", () => {
    for (const leave of [
      (h: RealmHarness) => h.members.assignRole(h.ids[0], name("bob"), "spectator", confirmed),
      (h: RealmHarness) => h.members.remove(h.ids[0], name("bob"))
    ]) {
      using h = new RealmHarness(["Alice", "Bob"]);
      const [alice, bob] = h.ids;
      h.members.assignRole(alice, name("bob"), "admin", confirmed);
      const { token } = h.realm.invitations.create(bob, { role: "admin" }, confirmed);
      assert.equal(h.realm.invitation(token).createdBy, bob);

      leave(h);

      assert.throws(() => h.realm.invitation(token), InvitationNotFoundError, String(leave));
      assert.deepEqual(h.realm.invitations.pending(alice), [], String(leave));
    }
  });

  test("ends an invitation at its expiry, or once the project drops its role", (t) => {
    t.mock.timers.enable({ apis: ["Date"] });
    using h = new RealmHarness(["Alice"]);
    const [alice] = h.ids;
    const { invitation, token } = h.realm.invitations.create(alice, { role: "member" }, confirmed);

    t.mock.timers.tick(INVITATION_LIFETIME_MS - 1);
    assert.deepEqual(h.realm.invitation(token), invitation);
    h.realm.replaceRoles(new AccountRoles({
      roles: ["spectator"],
      defaultRole: "spectator"
    }));
    assert.throws(() => h.realm.invitation(token), InvitationRefusedError);
    assert.throws(() => h.realm.invitation("not a token"), InvitationNotFoundError);

    t.mock.timers.tick(1);
    assert.throws(() => h.realm.invitation(token), InvitationNotFoundError);
    assert.throws(() => h.realm.invitations.revoke(alice, invitation.id), InvitationNotFoundError);
    assert.deepEqual(h.realm.invitations.pending(alice), []);
  });
});
