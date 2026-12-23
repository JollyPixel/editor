// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetRoomExtension } from "#src/index.ts";
import type { RoomCommand } from "../../helpers/live/commandRoom.ts";
import { counterSnapshotSchema } from "../../helpers/protocols.ts";
import {
  counterRoomBinding,
  counterRoomCommands,
  recordingClient,
  recordingRoom,
  roomPeer
} from "../../helpers/rooms.ts";

interface SnapshotRoomOptions {
  encodeSnapshot?: (version: number | undefined) => Promise<unknown>;
  compressSnapshot?: boolean;
}

function snapshotRoom(
  options: SnapshotRoomOptions = {}
) {
  const { encodeSnapshot, compressSnapshot } = options;
  const room = {
    version: 1 as number | undefined,
    encodes: 0,
    snapshots: 0,
    async join(clientId: string) {
      const client = recordingClient(clientId);
      await extension.onClientConnect(client, roomPeer(clientId), recordingRoom().context);

      return {
        message: client.received[0],
        compress: client.sendOptions[0]?.compress
      };
    },
    async resync(clientId: string) {
      const { context, direct } = recordingRoom();
      await extension.onResync(clientId, context);

      return direct[0].payload;
    }
  };
  const extension = new AssetRoomExtension<RoomCommand>(
    counterRoomBinding({ version: () => room.version }),
    counterRoomCommands<RoomCommand>(),
    {
      snapshotSchema: counterSnapshotSchema,
      compressSnapshot,
      snapshot: () => {
        room.snapshots++;

        return { value: `plain@${room.version}` };
      },
      encodeSnapshot: encodeSnapshot === undefined ? undefined : () => {
        room.encodes++;

        return encodeSnapshot(room.version);
      },
      arbitrate: () => null
    },
    {
      append: () => assert.fail("unexpected append")
    }
  );

  return room;
}

async function encoded(
  version: number | undefined
): Promise<unknown> {
  return { value: `encoded@${version}` };
}

function snapshot(
  form: "plain" | "encoded",
  version: number
) {
  return { type: "snapshot", data: { value: `${form}@${version}` }, version };
}

describe("AssetRoomExtension — encoded snapshots", () => {
  test("joins and resyncs at the same version share one encode", async() => {
    const room = snapshotRoom({ encodeSnapshot: encoded });

    assert.deepEqual((await room.join("a")).message, snapshot("encoded", 1));
    assert.deepEqual((await room.join("b")).message, snapshot("encoded", 1));
    assert.deepEqual(await room.resync("a"), snapshot("encoded", 1));
    assert.strictEqual(room.encodes, 1);

    room.version = 2;
    assert.deepEqual((await room.join("c")).message, snapshot("encoded", 2));
    assert.strictEqual(room.encodes, 2);
  });

  test("a version change during the encode sends the plain snapshot", async() => {
    const room = snapshotRoom({
      encodeSnapshot: (version) => {
        room.version = 2;

        return encoded(version);
      }
    });

    assert.deepEqual((await room.join("a")).message, snapshot("plain", 2));
  });

  test("a failed encode falls back to the plain snapshot", async() => {
    const room = snapshotRoom({
      encodeSnapshot: () => Promise.reject(new Error("encode failed"))
    });

    assert.deepEqual((await room.join("a")).message, snapshot("plain", 1));
  });

  test("an encode resolving null sends the plain snapshot and is not retried", async() => {
    const room = snapshotRoom({
      encodeSnapshot: () => Promise.resolve(null),
      compressSnapshot: true
    });

    assert.strictEqual((await room.join("a")).compress, true);
    assert.deepEqual((await room.join("b")).message, snapshot("plain", 1));
    assert.strictEqual(room.encodes, 1);
  });

  test("an encoded snapshot replaces the plain one of its version", async() => {
    const room = snapshotRoom({ encodeSnapshot: encoded });
    assert.deepEqual(await room.resync("a"), snapshot("plain", 1));

    assert.deepEqual((await room.join("b")).message, snapshot("encoded", 1));
  });
});

describe("AssetRoomExtension — plain snapshots", () => {
  test("only a compressing kind's plain snapshot asks for deflate", async() => {
    const cases = [
      { compressSnapshot: true, compress: true },
      { compressSnapshot: undefined, compress: false },
      { compressSnapshot: true, encodeSnapshot: encoded, compress: false }
    ];
    for (const { compress, ...options } of cases) {
      assert.strictEqual((await snapshotRoom(options).join("a")).compress, compress);
    }
  });

  test("joins and resyncs at one version share one snapshot", async() => {
    const room = snapshotRoom();

    await room.join("a");
    await room.join("b");
    await room.resync("a");
    assert.strictEqual(room.snapshots, 1);

    room.version = 2;
    assert.deepEqual((await room.join("b")).message, snapshot("plain", 2));
    assert.strictEqual(room.snapshots, 2);
  });

  test("a room without a version sends a fresh snapshot without one", async() => {
    const room = snapshotRoom({ encodeSnapshot: encoded });
    room.version = undefined;

    await room.join("a");
    assert.deepEqual((await room.join("b")).message, {
      type: "snapshot",
      data: { value: "plain@undefined" }
    });
    assert.strictEqual(room.snapshots, 2);
  });
});
