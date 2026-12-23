// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  ASSET_RENAMED,
  ASSET_UPDATED,
  SNAPSHOT_ACTOR
} from "#src/index.ts";
import { upcastLegacyIncrement } from "../../helpers/kinds.ts";
import {
  commandRoom,
  type CommandRoom,
  type CommandRoomOptions
} from "../../helpers/live/commandRoom.ts";
import { COUNTER_COMMAND } from "../../helpers/rooms.ts";

function increment(
  clientId: string,
  seq: number
) {
  return { action: "increment", seq, clientId };
}

function snapshotAt(
  version: number
) {
  return { type: "snapshot", data: { value: version }, version };
}

describe("AssetRoomExtension — resume", () => {
  test("answers with the commands after the resumed version and the previous ack", async() => {
    const room = commandRoom();
    await room.join("old");
    await room.send("old", { seq: 1 });
    await room.send("peer", { seq: 1 });
    await room.send("old", { seq: 2 });
    room.extension.onClientDisconnect("old");

    assert.deepEqual(await room.join("new", { clientId: "old", version: 1 }), [
      {
        type: "catch-up",
        data: [increment("peer", 1), increment("old", 2)],
        version: 3,
        acks: { old: 2 }
      }
    ]);
    assert.deepEqual(await room.join("other", { clientId: "old" }), [
      { ...snapshotAt(3), acks: { old: 2 } }
    ]);
  });

  test("skips renames and scheduled snapshots, and upcasts stored commands", async() => {
    const room = commandRoom({ upcast: upcastLegacyIncrement });
    room.record(COUNTER_COMMAND, { action: "inc", seq: 1, clientId: "peer" });
    room.record(ASSET_RENAMED);
    room.record(ASSET_UPDATED, {}, SNAPSHOT_ACTOR);

    assert.deepEqual(await room.join("new", { clientId: "old", version: 0 }), [
      { type: "catch-up", data: [increment("peer", 1)], version: 3 }
    ]);
  });

  test("waits for the previous connection to leave before answering", async() => {
    const room = commandRoom();
    await room.join("old");

    let answered = false;
    const joined = room.join("new", { clientId: "old", version: 0 })
      .finally(() => {
        answered = true;
      });
    await room.send("old", { seq: 1 });
    await setImmediate();
    assert.strictEqual(answered, false);
    room.extension.onClientDisconnect("old");

    assert.deepEqual(await joined, [
      { type: "catch-up", data: [increment("old", 1)], version: 1, acks: { old: 1 } }
    ]);
  });

  test("stops waiting for the previous connection after the timeout", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const room = commandRoom({ extension: { departureTimeout: 50 } });
    await room.join("old");

    const joined = room.join("new", { clientId: "old", version: 0 });
    t.mock.timers.tick(50);

    assert.deepEqual(await joined, [{ type: "catch-up", data: [], version: 0 }]);
  });
});

describe("AssetRoomExtension — resume answered with a snapshot", () => {
  interface FallbackCase {
    name: string;
    options?: CommandRoomOptions;
    commands: number;
    prepare?: (room: CommandRoom) => void;
    resume?: unknown;
    version: number;
  }

  const kFromStart = { clientId: "old", version: 0 };
  const cases: FallbackCase[] = [
    { name: "a join without resume", commands: 1, version: 1 },
    {
      name: "a malformed resume",
      commands: 1,
      resume: { clientId: "old", version: 0.5 },
      version: 1
    },
    {
      name: "a stored command that cannot be upcast without the state",
      options: { upcast: () => null },
      commands: 1,
      resume: kFromStart,
      version: 1
    },
    {
      name: "a content change in the range",
      commands: 1,
      prepare: (room) => room.record(ASSET_UPDATED),
      resume: kFromStart,
      version: 2
    },
    {
      name: "a range past the resume limit",
      options: { extension: { resumeLimit: 2 } },
      commands: 3,
      resume: kFromStart,
      version: 3
    },
    {
      name: "a version the room does not have",
      commands: 2,
      resume: { clientId: "old", version: 5 },
      version: 2
    },
    {
      name: "a gap compaction left in the range",
      commands: 5,
      prepare: (room) => room.log.splice(2, 2),
      resume: { clientId: "old", version: 2 },
      version: 5
    }
  ];
  for (const { name, options, commands, prepare, resume, version } of cases) {
    test(name, async() => {
      const room = commandRoom(options);
      for (let seq = 1; seq <= commands; seq++) {
        await room.send("peer", { seq });
      }
      prepare?.(room);

      assert.deepEqual(await room.join("new", resume), [snapshotAt(version)]);
    });
  }
});
