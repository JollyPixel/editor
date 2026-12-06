// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { AccountActivity } from "#src/AccountActivity.ts";
import { ADMIN_ROLE } from "#src/account/Account.ts";
import { AccountRoles } from "#src/auth/AccountRoles.ts";
import { INVITATION_LIFETIME_MS } from "#src/invitation/Invitation.ts";
import { Invitations } from "#src/invitation/Invitations.ts";
import { InvitationNotFoundError } from "#src/invitation/errors/InvitationNotFoundError.ts";
import { InvitationRefusedError } from "#src/invitation/errors/InvitationRefusedError.ts";
import type { MemberDirectory } from "#src/realm/MemberDirectory.ts";
import { InvitationRequiredError } from "#src/realm/errors/InvitationRequiredError.ts";
import { SecretToken } from "#src/auth/SecretToken.ts";
import type { AccountsDatabase } from "#src/store/AccountsDatabase.ts";
import {
  ADDRESS,
  REALM,
  activeAccount,
  createMembers,
  databaseWith,
  name,
  registration,
  requestAccess
} from "../helpers/accounts.ts";

interface Harness extends Disposable {
  database: AccountsDatabase;
  members: MemberDirectory;
  invitations: Invitations;
  activity: AccountActivity[];
  owner: string;
  bob: string;
}

function harness(
  join: "open" | "request" | "invite" = "invite"
): Harness {
  const database = databaseWith("Alice", "Bob");
  const members = createMembers(database, { join });
  const invitations = new Invitations(database.realm(REALM).invitations, members);
  const activity: AccountActivity[] = [];
  members.events.on("activity", (entry) => activity.push(entry));
  const [owner, bob] = [...database.accounts].map((account) => account.id);

  return {
    database,
    members,
    invitations,
    activity,
    owner,
    bob,
    [Symbol.dispose]() {
      members[Symbol.dispose]();
      database.close();
    }
  };
}

function register(
  h: Harness,
  username: string,
  invitation?: string
) {
  return h.members.register(
    {
      ...registration(username),
      options: { invitation }
    },
    ADDRESS
  );
}

describe("Invitations", () => {
  test("lets only an admin create, list and revoke invitations of a declared role", () => {
    using h = harness();

    const { invitation, token } = h.invitations.create(h.owner, {
      role: "member",
      email: " Carol@Example.org "
    });

    assert.equal(invitation.email, "carol@example.org");
    assert.equal(invitation.expiresAt - invitation.createdAt, INVITATION_LIFETIME_MS);
    assert.ok(SecretToken.parse(token) !== null);
    assert.deepEqual(h.invitations.pending(h.owner), [invitation]);
    assert.throws(() => h.invitations.create(h.bob, { role: "member" }), InvitationRefusedError);
    assert.throws(() => h.invitations.pending(h.bob), InvitationRefusedError);
    assert.throws(() => h.invitations.create(h.owner, { role: "wizard" }), InvitationRefusedError);
    assert.throws(
      () => h.invitations.create(h.owner, { role: "member", email: "nope" }),
      InvitationRefusedError
    );
    assert.throws(() => h.invitations.revoke(h.bob, invitation.id), InvitationRefusedError);

    h.invitations.revoke(h.owner, invitation.id);

    assert.deepEqual(h.invitations.pending(h.owner), []);
    assert.throws(() => h.members.invitation(token), InvitationNotFoundError);
    assert.throws(() => h.invitations.revoke(h.owner, invitation.id), InvitationNotFoundError);
    assert.deepEqual(
      h.activity.map((entry) => entry.type),
      ["invitation-created", "invitation-revoked"]
    );
  });

  test("registers an invited account in an invite-only project with the invited role, once", async() => {
    using h = harness("invite");
    const { invitation, token } = h.invitations.create(h.owner, { role: "member" });

    await assert.rejects(register(h, "Carol"), InvitationRequiredError);
    const carol = await activeAccount(register(h, "Carol", token));

    assert.equal(carol.role, "member");
    assert.deepEqual(h.invitations.pending(h.owner), []);
    await assert.rejects(register(h, "Dave", token), InvitationNotFoundError);
    assert.deepEqual(
      h.activity.find((entry) => entry.type === "invited"),
      {
        type: "invited",
        actorId: invitation.createdBy,
        accountId: carol.id,
        username: "Carol",
        role: "member"
      }
    );
  });

  test("approves a pending request with the invited role", () => {
    using h = harness("request");
    const carol = requestAccess(h.database, "Carol");
    const { token } = h.invitations.create(h.owner, { role: "member" });

    assert.equal(h.members.member(carol.id), null);

    assert.equal(h.members.redeem(token, carol.id).role, "member");
    assert.equal(h.members.member(carol.id)?.role, "member");
  });

  test("keeps an active member's role without spending the invitation", () => {
    using h = harness("open");
    const { token } = h.invitations.create(h.owner, { role: "member" });

    assert.equal(h.members.redeem(token, h.bob).role, "spectator");
    assert.equal(h.members.redeem(token, h.owner).owner, true);
    assert.equal(h.invitations.pending(h.owner).length, 1);
  });

  test("lets an email-bound invitation through only for that address, vouched for", async() => {
    using h = harness("request");
    const carol = requestAccess(h.database, "Carol");
    const { token } = h.invitations.create(h.owner, {
      role: "member",
      email: "carol@example.org"
    });

    await assert.rejects(register(h, "Dave", token), InvitationRefusedError);
    assert.throws(() => h.members.redeem(token, carol.id, ["dave@example.org"]), InvitationRefusedError);
    assert.equal(h.invitations.pending(h.owner).length, 1);

    assert.equal(h.members.redeem(token, carol.id, ["CAROL@example.org"]).role, "member");
  });

  test("stops the invitations of an admin who is demoted or removed", () => {
    for (const leave of ["demote", "remove"] as const) {
      using h = harness();
      h.members.assignRole(h.owner, name("Bob"), ADMIN_ROLE);
      const { token } = h.invitations.create(h.bob, { role: ADMIN_ROLE });

      if (leave === "demote") {
        h.members.assignRole(h.owner, name("Bob"), "spectator");
      }
      else {
        h.members.remove(h.owner, name("Bob"));
      }

      assert.throws(() => h.members.invitation(token), InvitationNotFoundError, leave);
      assert.deepEqual(h.invitations.pending(h.owner), [], leave);
    }
  });

  test("ends an invitation at its expiry", (t) => {
    t.mock.timers.enable({ apis: ["Date"] });
    using h = harness();
    const { token } = h.invitations.create(h.owner, { role: "member" });

    t.mock.timers.tick(INVITATION_LIFETIME_MS - 1);
    assert.equal(h.members.invitation(token).role, "member");

    t.mock.timers.tick(1);
    assert.throws(() => h.members.invitation(token), InvitationNotFoundError);
    assert.deepEqual(h.invitations.pending(h.owner), []);
  });

  test("refuses an invitation whose role the project no longer declares", () => {
    using h = harness();
    const { token } = h.invitations.create(h.owner, { role: "member" });
    h.members.replaceRoles(new AccountRoles({
      roles: ["spectator"],
      defaultRole: "spectator"
    }));

    assert.throws(() => h.members.invitation(token), InvitationRefusedError);
    assert.throws(() => h.members.invitation("not a token"), InvitationNotFoundError);
  });
});
