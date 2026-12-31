// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  confirmed,
  REALM,
  REQUESTER,
  ROLES,
  createDatabase,
  credentials
} from "../helpers/RealmHarness.ts";
import { RosterServer } from "../helpers/RosterServer.ts";
import { Accounts } from "#src/node.ts";

describe("AccountsExtension password confirmation", () => {
  test("asks for the password of each change that gives rights or deletes an account", async() => {
    using accounts = new Accounts({ database: createDatabase() });
    const realm = accounts.realm(REALM, { roles: ROLES });
    const alice = await accounts.createOwner(credentials("Alice"));
    for (const username of ["Bob", "Carol", "Dave", "Erin"]) {
      const { id } = await accounts.provision(username);
      if (username !== "Bob") {
        realm.join(id);
      }
    }
    await using server = new RosterServer(realm);
    let asked = 0;
    const roster = await server.connect(alice.id, {
      confirm: () => {
        asked++;

        return accounts.confirmPassword(alice.id, credentials("Alice"), REQUESTER);
      }
    });

    for (const [command, expected] of [
      [() => roster.invite("bob", "member"), 1],
      [() => roster.assignRole("bob", "spectator"), 2],
      [() => roster.approve("carol", "member"), 3],
      [() => roster.deny("dave"), 3],
      [() => roster.remove("carol"), 3],
      [() => roster.deleteAccount("erin"), 4],
      [() => roster.transferOwnership("bob"), 5]
    ] as const) {
      await command();
      assert.equal(asked, expected, String(command));
    }
    assert.equal(accounts.owner()?.username, "Bob");
  });

  test("refuses a change that is not allowed without asking for the password", async() => {
    using accounts = new Accounts({ database: createDatabase() });
    const realm = accounts.realm(REALM, { roles: ROLES, join: "open" });
    const alice = await accounts.createOwner(credentials("Alice"));
    const bob = await realm.register(credentials("Bob"), REQUESTER);
    assert.ok(bob.status === "active");
    await accounts.provision("Carol");
    realm.invite(alice.id, "Carol", "member", confirmed);
    await using server = new RosterServer(realm);
    const options = {
      confirm: () => assert.fail("asked for the password")
    };
    const member = await server.connect(bob.account.id, options);
    const owner = await server.connect(alice.id, options);

    for (const refused of [
      () => member.assignRole("carol", "admin"),
      () => member.deleteAccount("carol"),
      () => member.transferOwnership("carol"),
      () => owner.assignRole("carol", "wizard"),
      () => owner.invite("nobody", "member")
    ]) {
      await assert.rejects(refused, { name: "AccountsRejectedError", code: null }, String(refused));
    }
  });

  test("changes nothing without a valid confirmation", async() => {
    using accounts = new Accounts({ database: createDatabase() });
    const realm = accounts.realm(REALM, { roles: ROLES });
    const alice = await accounts.createOwner(credentials("Alice"));
    const bob = await accounts.provision("Bob");
    realm.invite(alice.id, "Bob", "spectator", confirmed);
    await using server = new RosterServer(realm);

    const refused = {
      name: "AccountsRejectedError",
      code: "confirmation-required"
    };
    for (const [options, expected] of [
      [{}, refused],
      [{ confirm: async() => null }, { name: "ConfirmationDeclinedError" }],
      [{ confirm: async() => "guess" }, refused]
    ] as const) {
      const roster = await server.connect(alice.id, options);
      await assert.rejects(roster.assignRole("bob", "admin"), expected);
    }
    assert.equal(realm.member(bob.id)?.role, "spectator");
  });
});
