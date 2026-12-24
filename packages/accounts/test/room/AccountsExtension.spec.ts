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
  Server
} from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  OTHER_REALM,
  RealmHarness,
  name,
  type RealmHarnessOptions
} from "../helpers/RealmHarness.ts";
import { solidPng } from "../helpers/solidPng.ts";
import { Membership } from "#src/realm/Membership.ts";
import {
  AccountsRejectedError,
  AccountsRoster
} from "#src/index.ts";

class RosterServer extends RealmHarness implements AsyncDisposable {
  #joining: string[] = [];
  #clients: Client[] = [];
  #server: Server;
  #loopback: LoopbackTransport;

  constructor(
    usernames: string[],
    options?: RealmHarnessOptions,
    revocations = true
  ) {
    super(usernames, options);
    this.#server = new Server({
      auth: {
        authenticate: () => {
          return {
            subject: this.#joining.shift() ?? "",
            role: "spectator"
          };
        },
        watchRevocations: revocations ?
          (listener) => this.realm.watchRevocations(listener) :
          undefined
      }
    });
    this.#server.register(this.realm.extension);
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
    this[Symbol.dispose]();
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
    await using server = new RosterServer(["Alice", "Bob"]);
    const [alice, bob] = server.ids;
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
    await using server = new RosterServer(["Alice", "Bob"]);
    const [alice] = server.ids;
    const roster = await server.connect(alice);

    assert.deepEqual(
      await changed(roster, () => server.members.assignRole(alice, name("bob"), "member")),
      ["Alice:admin:on", "Bob:member:off"]
    );
    const image = await solidPng();
    await changed(roster, () => server.accounts.replaceAvatar(alice, image));
    assert.equal([...roster][0].avatar, server.accounts.account(alice)?.avatar);
    assert.match([...roster][0].avatar ?? "", /avatar\?v=/);
  });

  test("pushes access requests to admins only", async() => {
    await using server = new RosterServer(["Alice", "Bob"], { requests: ["Carol"] });
    const [alice, bob, carol] = server.ids;

    const admin = await server.connect(alice);
    const spectator = await server.connect(bob);

    assert.deepEqual(admin.requests, [{ id: carol, username: "Carol" }]);
    assert.deepEqual(spectator.requests, []);
    assert.deepEqual(summary(spectator), ["Alice:admin:on", "Bob:spectator:on"]);
  });
});

describe("AccountsExtension commands", () => {
  test("applies each command and pushes the roster it leaves", async() => {
    await using server = new RosterServer(["Alice", "Bob"], { requests: ["Carol", "Dave"] });
    using _other = new RealmHarness(["Erin"], {
      database: server.database,
      realmId: OTHER_REALM
    });
    const roster = await server.connect(server.ids[0]);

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
    assert.equal(server.database.accounts.size, 4);
  });

  test("answers an admin who demotes itself before revoking its connection", {
    timeout: 2_000
  }, async() => {
    await using server = new RosterServer(["Alice", "Bob"]);
    const [alice, bob] = server.ids;
    server.members.assignRole(alice, name("bob"), "admin");
    const roster = await server.connect(bob);

    await roster.assignRole("bob", "member");
  });

  test("rejects a command by the current role of its sender, or left unanswered", async() => {
    await using server = new RosterServer(["Alice", "Bob", "Carol"], {}, false);
    const [alice, bob] = server.ids;
    server.enroll(Membership.active("project", bob, "admin"));
    const roster = await server.connect(bob);

    await assert.rejects(roster.remove("!"), /^AccountsRejectedError: a username/);
    server.members.assignRole(alice, name("bob"), "member");
    await assert.rejects(roster.remove("carol"), /only an admin manages accounts/);
    const pending = roster.remove("carol");
    roster.dispose();
    await assert.rejects(pending, AccountsRejectedError);
    assert.equal(server.members.member(server.ids[2])?.username, "Carol");
  });
});
