// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  commandRoom,
  type RoomCommand
} from "../../helpers/live/commandRoom.ts";

describe("AssetRoomExtension — refused and narrowed commands", () => {
  test("a refused command is not appended and resyncs its author alone", async() => {
    for (const correct of [undefined, () => null]) {
      const room = commandRoom({ protocol: { arbitrate: () => null, correct } });

      await room.send("bob", { seq: 9 });
      await room.send("alice", { seq: 2 });
      await room.send("carol");

      const snapshot = { type: "snapshot", data: { value: 0 }, version: 0 };
      assert.deepEqual(room.log, []);
      assert.deepEqual(room.broadcasts, []);
      assert.deepEqual(room.direct, [
        { clientId: "bob", payload: { ...snapshot, acks: { bob: 9 }, refused: 9 } },
        { clientId: "alice", payload: { ...snapshot, acks: { alice: 2 }, refused: 2 } },
        { clientId: "carol", payload: snapshot }
      ]);
    }
  });

  test("a protocol's correction replaces the snapshot sent to the author", async() => {
    const narrowed = { action: "increment", clientId: "alice" };
    const cases = [
      { admitted: null, refused: { refused: 4 } },
      { admitted: narrowed, refused: {} }
    ];
    for (const { admitted, refused } of cases) {
      const corrections: (RoomCommand | null)[] = [];
      const room = commandRoom({
        protocol: {
          arbitrate: () => (admitted === null ? null : { command: admitted }),
          correct: (command, given) => {
            corrections.push(given);

            return command;
          }
        }
      });

      await room.send("alice", { seq: 4 });

      assert.strictEqual(corrections[0], admitted);
      assert.deepEqual(room.direct, [
        {
          clientId: "alice",
          payload: {
            type: "correction",
            data: { ...narrowed, seq: 4 },
            acks: { alice: 4 },
            ...refused
          }
        }
      ]);
    }
  });

  test("a narrowed command is broadcast, and resyncs its author unless it rebases", async() => {
    for (const authorRebases of [false, true]) {
      const room = commandRoom({
        protocol: {
          authorRebases,
          arbitrate: (command) => {
            return {
              command: { ...command, action: "decrement" }
            };
          }
        }
      });

      await room.send("alice");

      assert.partialDeepStrictEqual(room.broadcasts, [{ data: { action: "decrement" } }]);
      assert.deepEqual(
        room.direct.map(({ payload }) => payload),
        authorRebases ? [] : [{ type: "snapshot", data: { value: 1 }, version: 1 }]
      );
    }
  });
});

describe("AssetRoomExtension — acks", () => {
  test("a protocol's broadcast snapshot acknowledges every present member", async() => {
    const room = commandRoom({
      protocol: {
        broadcast: () => {
          return { type: "snapshot", data: { value: 8 } };
        }
      }
    });

    await room.send("bob", { seq: 3 });
    await room.send("alice", { seq: 5 });
    room.extension.onClientDisconnect("bob");
    await room.send("alice", { seq: 6 });

    const snapshot = { type: "snapshot", data: { value: 8 } };
    assert.deepEqual(room.broadcasts, [
      { ...snapshot, version: 1, acks: { bob: 3 } },
      { ...snapshot, version: 2, acks: { bob: 3, alice: 5 } },
      { ...snapshot, version: 3, acks: { alice: 6 } }
    ]);
  });

  test("answers a resync with a snapshot acknowledging the client", async() => {
    const room = commandRoom();

    await room.send("alice", { seq: 6 });
    await room.extension.onResync("alice", room.context);

    assert.deepEqual(room.direct, [
      {
        clientId: "alice",
        payload: { type: "snapshot", data: { value: 1 }, version: 1, acks: { alice: 6 } }
      }
    ]);
  });
});
