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
  addMembership,
  databaseWith,
  findMembership,
  name,
  requestAccess
} from "../helpers/accounts.ts";
import { Enrollment } from "#src/realm/Enrollment.ts";
import { Membership } from "#src/realm/Membership.ts";

describe("MemberRepository", () => {
  test("pairs an account with its membership of the realm, by id and by name", () => {
    using database = databaseWith("Alice", "Bob");
    const [alice, bob] = database.accounts;
    addMembership(database, Membership.active(OTHER_REALM, bob.id, "member"));
    const members = database.realm(REALM).members;

    assert.deepEqual(members.byId(alice.id), new Enrollment(alice, null));
    assert.deepEqual(
      members.named(name("BOB")),
      new Enrollment(bob, Membership.active(REALM, bob.id, "spectator"))
    );
    assert.equal(members.byId("missing"), null);
  });

  test("lists the owner and active members in account order, and requests apart", () => {
    using database = databaseWith("Alice", "Bob");
    const [alice, bob] = database.accounts;
    const carol = requestAccess(database, "Carol");
    const members = database.realm(REALM).members;

    assert.deepEqual(
      members.admitted().map(({ account }) => account.id),
      [alice.id, bob.id]
    );
    assert.deepEqual(
      members.requests().map(({ account }) => account.id),
      [carol.id]
    );
    assert.equal(members.pendingSize(), 1);
    assert.equal(database.realm(OTHER_REALM).members.pendingSize(), 0);
  });

  test("renames a role in its realm only and returns the moved accounts", () => {
    using database = databaseWith("Alice", "Bob");
    const [, bob] = database.accounts;
    addMembership(database, Membership.active(OTHER_REALM, bob.id, "spectator"));
    const members = database.realm(REALM).members;

    assert.deepEqual(members.renameRole("spectator", "viewer"), [bob.id]);
    assert.deepEqual(members.holders("viewer"), [bob.id]);
    assert.deepEqual(members.holders("spectator"), []);
    assert.equal(findMembership(database, OTHER_REALM, bob.id)?.role, "spectator");
  });

  test("saves one membership per account and deletes it in its realm only", () => {
    using database = databaseWith("Alice", "Bob");
    const [, bob] = database.accounts;
    addMembership(database, Membership.active(OTHER_REALM, bob.id, "member"));
    const members = database.realm(REALM).members;

    members.save(Membership.active(REALM, bob.id, "member"));
    assert.deepEqual(
      findMembership(database, REALM, bob.id),
      Membership.active(REALM, bob.id, "member")
    );

    members.delete(bob.id);
    assert.equal(findMembership(database, REALM, bob.id), null);
    assert.deepEqual(
      findMembership(database, OTHER_REALM, bob.id),
      Membership.active(OTHER_REALM, bob.id, "member")
    );
  });
});
