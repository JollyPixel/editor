// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  beforeEach,
  describe,
  mock,
  test
} from "node:test";

// Import Internal Dependencies
import { PeopleFilter } from "../../src/network/people/PeopleFilter.ts";
import { peerProfileColor } from "../../src/network/peerProfile.ts";
import {
  LOCAL_PROFILE,
  createRosterHarness,
  readMessages,
  type RosterHarness
} from "../helpers/network/rosterHarness.ts";

// CONSTANTS
const kAlan = {
  profile: { username: "Alan", peerId: "a" }
};

function clientIds(
  harness: RosterHarness
): string[] {
  return harness.peers().map(({ clientId }) => clientId);
}

describe("PeerRoster", () => {
  beforeEach(() => {
    mock.timers.enable({ apis: ["setTimeout"] });
  });

  afterEach(() => {
    mock.timers.reset();
  });

  test("publishes the local peer alone, keyed by its connection, before anyone joins", () => {
    const harness = createRosterHarness();

    assert.deepStrictEqual(harness.peers(), [
      {
        clientId: harness.room.clientId,
        displayName: "Ada",
        color: peerProfileColor("ignored", LOCAL_PROFILE),
        peerId: "local-peer",
        avatar: undefined,
        self: true
      }
    ]);
  });

  test("lists a hidden person without announcing them", () => {
    const people = new PeopleFilter();
    people.shown = "members";
    const harness = createRosterHarness({ people });

    harness.join("client-g", {
      profile: {
        username: "Guest25050",
        visitor: true
      }
    });
    harness.join("client-a", kAlan);
    harness.leave("client-g");

    assert.deepStrictEqual(clientIds(harness), ["local", "client-a"]);
    assert.deepStrictEqual(readMessages(harness.log), ["Alan has joined"]);
  });

  test("lists the members carried by the join sync without announcing them", () => {
    const harness = createRosterHarness();
    harness.addPeer("client-a", kAlan);
    harness.sync();

    assert.deepStrictEqual(clientIds(harness), ["local", "client-a"]);
    assert.deepStrictEqual(readMessages(harness.log), []);
  });

  test("keeps the local peer first and sorts the remote ones", () => {
    const harness = createRosterHarness({ log: false });
    harness.join("client-z", { profile: { username: "Zoe", peerId: "z" } });
    harness.join("client-a", kAlan);

    assert.deepStrictEqual(
      harness.peers().map(({ displayName, self = false }) => [displayName, self]),
      [["Ada", true], ["Alan", false], ["Zoe", false]]
    );
  });

  test("takes a peer's identity from its stamped profile, not its connection", () => {
    const harness = createRosterHarness();
    harness.join("client-a", {
      profile: {
        ...kAlan.profile,
        avatar: "/api/accounts/a/avatar?v=2"
      }
    });
    const [, alan] = harness.peers();

    assert.strictEqual(alan.color, peerProfileColor("another-connection", { peerId: "a" }));
    assert.strictEqual(alan.peerId, "a");
    assert.strictEqual(alan.avatar, "/api/accounts/a/avatar?v=2");
  });

  test("reads a peer that joined without an identity as a guest", () => {
    const harness = createRosterHarness();
    harness.join("client-a", { profile: {} });
    const [, guest] = harness.peers();

    assert.strictEqual(guest.displayName, "Guest");
    assert.strictEqual(guest.peerId, undefined);
    assert.strictEqual(guest.avatar, undefined);
  });

  test("announces a person on their first connection and after their last one", () => {
    const harness = createRosterHarness();
    harness.join("client-a", kAlan);
    harness.join("client-b", kAlan);
    harness.leave("client-a");
    assert.deepStrictEqual(readMessages(harness.log), ["Alan has joined"]);

    harness.leave("client-b");
    assert.deepStrictEqual(readMessages(harness.log), ["Alan has left", "Alan has joined"]);
    assert.deepStrictEqual(clientIds(harness), ["local"]);
  });

  test("never lists nor announces an observer or the local person's other connections", () => {
    const harness = createRosterHarness();
    harness.emit("peer-joined", { clientId: "local" });
    for (const observer of [true, false]) {
      harness.join("other-tab", {
        profile: {
          ...LOCAL_PROFILE,
          observer
        }
      });
      assert.deepStrictEqual(clientIds(harness), ["local"]);
      assert.strictEqual(harness.peers()[0].self, true);
      harness.leave("other-tab");
    }

    assert.deepStrictEqual(readMessages(harness.log), []);
  });

  test("lists a person once, under their first connection id, with any connection's activity", () => {
    const harness = createRosterHarness();
    harness.addPeer("client-b", {
      ...kAlan,
      presence: { activity: { label: "Placing trees" } }
    });
    harness.addPeer("client-a", kAlan);
    harness.sync();

    assert.deepStrictEqual(
      harness.peers().map(({ clientId, activity }) => [clientId, activity]),
      [["local", undefined], ["client-a", "Placing trees"]]
    );
  });

  test("empties the roster and unsubscribes on dispose", () => {
    const harness = createRosterHarness();
    harness.roster.dispose();

    assert.deepStrictEqual(harness.peers(), []);
    for (const event of ["sync", "peer-joined", "peer-left", "peer-profile"] as const) {
      assert.strictEqual(harness.listenerCount(event), 0, event);
    }
  });
});
