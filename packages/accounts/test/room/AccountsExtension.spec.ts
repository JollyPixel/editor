// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Client,
  LoopbackTransport,
  Server,
  type RightsMap,
  type RoomContext
} from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  OTHER_REALM,
  ROLES,
  RealmHarness,
  name
} from "../helpers/RealmHarness.ts";
import { solidPng } from "../helpers/solidPng.ts";
import { Membership } from "#src/realm/Membership.ts";
import {
  AccountsRejectedError,
  AccountsRoster
} from "#src/index.ts";
import {
  Accounts,
  type AccountsRealm
} from "#src/node.ts";

interface RosterServerOptions {
  revocations?: boolean;
  rights?: RightsMap;
}

class RosterServer implements AsyncDisposable {
  #joining: string[] = [];
  #clients: Client[] = [];
  #server: Server;
  #loopback: LoopbackTransport;

  constructor(
    realm: AccountsRealm,
    options: RosterServerOptions = {}
  ) {
    const { revocations = true, rights } = options;
    this.#server = new Server({
      rights,
      auth: {
        authenticate: () => {
          return {
            subject: this.#joining.shift() ?? "",
            role: "spectator"
          };
        },
        watchRevocations: revocations ?
          (listener) => realm.watchRevocations(listener) :
          undefined
      }
    });
    this.#server.register(realm.extension);
    this.#loopback = new LoopbackTransport({ server: this.#server });
  }

  async connect(
    accountId: string
  ): Promise<AccountsRoster> {
    this.#joining.push(accountId);
    const client = new Client({
      socket: () => this.#loopback.connect(),
      reconnect: false
    });
    this.#clients.push(client);
    const roster = AccountsRoster.join(client);
    await roster.ready;

    return roster;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    for (const client of this.#clients) {
      client.destroy();
    }
    await this.#server.close();
  }
}

function summary(
  roster: AccountsRoster
): string[] {
  return Array.from(
    roster,
    ({ username, role, online }) => `${username}:${role}:${online ? "on" : "off"}`
  );
}

async function changed(
  roster: AccountsRoster,
  change: () => unknown
): Promise<string[]> {
  const { promise, resolve } = Promise.withResolvers<void>();
  roster.once("change", resolve);
  await change();
  await promise;

  return summary(roster);
}

describe("AccountsExtension roster", () => {
  test("pushes every account, its role and whether it is online, as peers join and leave", async() => {
    using h = new RealmHarness(["Alice", "Bob"]);
    await using server = new RosterServer(h.realm);
    const [alice, bob] = h.ids;
    const roster = await server.connect(alice);
    let bobs: AccountsRoster | undefined;

    assert.deepEqual(roster.roles, ["admin", "member", "spectator"]);
    assert.deepEqual(summary(roster), ["Alice:admin:on", "Bob:spectator:off"]);
    assert.deepEqual(
      await changed(roster, async() => {
        bobs = await server.connect(bob);
      }),
      ["Alice:admin:on", "Bob:spectator:on"]
    );
    assert.deepEqual(
      await changed(roster, () => bobs?.dispose()),
      ["Alice:admin:on", "Bob:spectator:off"]
    );
  });

  test("pushes a change made outside the room, avatars included", async() => {
    using h = new RealmHarness(["Alice", "Bob"]);
    await using server = new RosterServer(h.realm);
    const [alice] = h.ids;
    const roster = await server.connect(alice);

    assert.deepEqual(
      await changed(roster, () => h.members.assignRole(alice, name("bob"), "member")),
      ["Alice:admin:on", "Bob:member:off"]
    );
    const image = await solidPng();
    await changed(roster, () => h.accounts.replaceAvatar(alice, image));
    assert.equal([...roster][0].avatar, h.accounts.account(alice)?.avatar);
    assert.match([...roster][0].avatar ?? "", /avatar\?v=/);
  });

  test("pushes access requests to admins only", async() => {
    using h = new RealmHarness(["Alice", "Bob"], { requests: ["Carol"] });
    await using server = new RosterServer(h.realm);
    const [alice, bob, carol] = h.ids;

    const admin = await server.connect(alice);
    const spectator = await server.connect(bob);

    assert.deepEqual(admin.requests, [{ id: carol, username: "Carol" }]);
    assert.deepEqual(spectator.requests, []);
    assert.deepEqual(summary(spectator), ["Alice:admin:on", "Bob:spectator:on"]);
  });
});

describe("AccountsExtension commands", () => {
  test("applies each command and pushes the roster it leaves", async() => {
    using h = new RealmHarness(["Alice", "Bob"], { requests: ["Carol", "Dave"] });
    await using server = new RosterServer(h.realm);
    using _other = new RealmHarness(["Erin"], {
      database: h.database,
      realmId: OTHER_REALM
    });
    const roster = await server.connect(h.ids[0]);

    for (const [command, expected] of [
      [() => roster.assignRole("bob", "member"), ["Bob:member:off"]],
      [() => roster.approve("carol", "member"), ["Bob:member:off", "Carol:member:off"]],
      [() => roster.deny("dave"), ["Bob:member:off", "Carol:member:off"]],
      [() => roster.remove("bob"), ["Carol:member:off"]],
      [() => roster.invite("erin", "spectator"), ["Carol:member:off", "Erin:spectator:off"]],
      [() => roster.deleteAccount("erin"), ["Carol:member:off"]],
      [() => roster.transferOwnership("carol"), ["Carol:admin:off"]]
    ] as const) {
      assert.deepEqual(await changed(roster, command), ["Alice:admin:on", ...expected], String(command));
    }
    assert.deepEqual(roster.requests, []);
    assert.deepEqual(Array.from(roster, ({ owner }) => owner), [false, true]);
    assert.equal(h.database.accounts.size, 4);
  });

  test("answers an admin who demotes itself before revoking its connection", {
    timeout: 2_000
  }, async() => {
    using h = new RealmHarness(["Alice", "Bob"]);
    await using server = new RosterServer(h.realm);
    const [alice, bob] = h.ids;
    h.members.assignRole(alice, name("bob"), "admin");
    const roster = await server.connect(bob);

    await roster.assignRole("bob", "member");
  });

  test("rejects a command by the current role of its sender, or left unanswered", async() => {
    using h = new RealmHarness(["Alice", "Bob", "Carol"]);
    await using server = new RosterServer(h.realm, { revocations: false });
    const [alice, bob] = h.ids;
    h.enroll(Membership.active("project", bob, "admin"));
    const roster = await server.connect(bob);

    await assert.rejects(roster.remove("!"), /^AccountsRejectedError: a username/);
    h.members.assignRole(alice, name("bob"), "member");
    await assert.rejects(roster.remove("carol"), /only an admin manages accounts/);
    const pending = roster.remove("carol");
    roster.dispose();
    await assert.rejects(pending, AccountsRejectedError);
    assert.equal(h.members.member(h.ids[2])?.username, "Carol");
  });

  test("keeps the former owner admin of a realm open in the same process", async() => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const [alice, bob] = h.ids;
    using accounts = new Accounts({ database: h.database });
    const realm = accounts.realm("project", { roles: ROLES });
    const other = accounts.realm(OTHER_REALM, { roles: ROLES });
    await using server = new RosterServer(realm);
    const roster = await server.connect(alice);

    await roster.transferOwnership("bob");

    assert.equal(accounts.owner()?.id, bob);
    assert.equal(other.member(alice)?.role, "admin");
  });

  test("rejects a command the rights table denies", async() => {
    using h = new RealmHarness(["Alice", "Bob"]);
    await using server = new RosterServer(h.realm, {
      rights: {
        spectator: {
          "accounts.accounts:remove": "void",
          "accounts.*": "write"
        }
      }
    });
    const roster = await server.connect(h.ids[0]);

    await roster.assignRole("bob", "member");
    await assert.rejects(roster.remove("bob"), AccountsRejectedError);
    assert.deepEqual(h.roster, ["Alice:admin", "Bob:member"]);
  });

  test("lets an unexpected failure through instead of answering it", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const context = {
      identity: { subject: h.ids[0] },
      room: { sendTo: () => assert.fail("the failure was answered") }
    } as unknown as RoomContext;
    h.database.close();

    assert.throws(
      () => h.realm.extension.onMessage("client", {
        type: "accounts:remove",
        requestId: "r1",
        username: "bob"
      }, context),
      /database is not open/
    );
  });
});
