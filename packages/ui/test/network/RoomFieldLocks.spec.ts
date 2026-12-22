// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import { ColorSequence } from "@jolly-pixel/color";

// Import Internal Dependencies
import { RoomFieldLocks } from "../../src/network/RoomFieldLocks.ts";
import { createRoomHarness } from "../helpers/network/roomHarness.ts";

// CONSTANTS
const kSelf = "local";
const kWidth = "map.width";
const kHeight = "map.height";
const kAccount = {
  username: "Me",
  peerId: "account-1"
};

function createLocks() {
  const harness = createRoomHarness(kAccount);
  const locks = new RoomFieldLocks(harness.room);
  let changes = 0;
  locks.subscribe(() => {
    changes++;
  });

  return {
    harness,
    locks,
    changes: () => changes,
    ids: (path: string) => locks.editors(path).map((peer) => peer.clientId),
    join(
      clientId: string,
      fieldLock: string | null = null,
      profile = {}
    ) {
      harness.addPeer(clientId, {
        profile: {
          username: clientId,
          peerId: `peer-${clientId}`,
          ...profile
        },
        presence: { fieldLock }
      });
      harness.emit("peer-joined", { clientId });
    },
    patch(clientId: string, patch: Record<string, unknown>) {
      harness.emit("peer-presence", { clientId, patch });
    }
  };
}

describe("RoomFieldLocks editors", () => {
  test("lists the local peer, keyed by its connection, once it claims", () => {
    const { locks } = createLocks();
    const before = locks.editors(kWidth);
    locks.claim(kWidth);
    const [local] = locks.editors(kWidth);

    assert.notEqual(locks.editors(kWidth), before);
    assert.equal(local.clientId, kSelf);
    assert.equal(local.self, true);
  });

  test("tells two connections of one account apart", () => {
    const { locks, join } = createLocks();
    join("transport-7", kWidth, kAccount);
    const [editor] = locks.editors(kWidth);

    assert.equal(editor.clientId, "transport-7");
    assert.notEqual(editor.self, true);
  });

  test("names and colors a remote editor from its profile", () => {
    const { locks, join } = createLocks();
    join("ada", kWidth);
    const [ada] = locks.editors(kWidth);

    assert.equal(ada.displayName, "ada");
    assert.equal(ada.color, ColorSequence.default.pick("peer-ada"));
  });

  test("leaves an observer out", () => {
    const { ids, join } = createLocks();
    join("preview", kWidth, {
      ...kAccount,
      observer: true
    });

    assert.deepEqual(ids(kWidth), []);
  });

  test("lists the local peer first, then the others in an order every client shares", () => {
    for (const order of [["lin", "ada"], ["ada", "lin"]]) {
      const { ids, join, locks } = createLocks();
      for (const clientId of order) {
        join(clientId, kWidth);
      }
      locks.claim(kWidth);

      assert.deepEqual(ids(kWidth), [kSelf, "ada", "lin"]);
    }
  });
});

describe("RoomFieldLocks claim and release", () => {
  test("a second claim replaces the first without releasing in between", () => {
    const { harness, ids, locks } = createLocks();
    locks.claim(kWidth);
    locks.claim(kHeight);

    assert.deepEqual(harness.published, [{ fieldLock: kWidth }, { fieldLock: kHeight }]);
    assert.deepEqual(ids(kWidth), []);
    assert.deepEqual(ids(kHeight), [kSelf]);
  });

  test("release publishes an explicit null, only for the path it holds", () => {
    const { harness, ids, locks } = createLocks();
    locks.claim(kWidth);
    locks.release(kHeight);
    assert.deepEqual(harness.published, [{ fieldLock: kWidth }]);
    assert.deepEqual(ids(kWidth), [kSelf]);

    locks.release(kWidth);
    assert.deepEqual(harness.published.at(-1), { fieldLock: null });
    assert.deepEqual(ids(kWidth), []);
  });

  test("follows a remote claim and its release", () => {
    const { ids, join, patch } = createLocks();
    join("ada");
    patch("ada", { fieldLock: kWidth });
    assert.deepEqual(ids(kWidth), ["ada"]);

    patch("ada", { fieldLock: null });
    assert.deepEqual(ids(kWidth), []);
  });
});

describe("RoomFieldLocks change notification", () => {
  test("a sync notifies late joiners but publishes nothing before a claim", () => {
    const { changes, harness, join } = createLocks();
    harness.sync();
    assert.equal(changes(), 1);

    join("ada");
    assert.deepEqual(harness.published, []);
  });

  test("ignores presence patches under other keys, returning the same editors", () => {
    const { changes, join, locks, patch } = createLocks();
    join("ada", kWidth);
    const editors = locks.editors(kWidth);
    const before = changes();
    patch("ada", { cursor: [1, 2] });

    assert.equal(changes(), before);
    assert.equal(locks.editors(kWidth), editors);
  });

  test("dispose detaches from the room and from its listeners", () => {
    const { changes, harness, join, locks } = createLocks();
    locks.dispose();
    join("ada", kWidth);

    assert.equal(changes(), 0);
    assert.equal(harness.listenerCount("peer-presence"), 0);
    assert.equal(harness.listenerCount("sync"), 0);
  });
});
