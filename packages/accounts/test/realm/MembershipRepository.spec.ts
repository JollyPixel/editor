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
  databaseWith
} from "../helpers/accounts.ts";
import { Membership } from "#src/realm/Membership.ts";

describe("MembershipRepository", () => {
  test("lists the memberships of an account in every realm, oldest first", () => {
    using database = databaseWith("Alice", "Bob");
    const [, bob] = database.accounts;
    addMembership(database, Membership.request(OTHER_REALM, bob.id, "member"));

    assert.deepEqual(database.memberships.ofAccount(bob.id), [
      Membership.active(REALM, bob.id, "spectator"),
      Membership.request(OTHER_REALM, bob.id, "member")
    ]);
    assert.deepEqual(
      database.memberships.realmIds().toSorted(),
      [OTHER_REALM, REALM].toSorted()
    );
  });
});
