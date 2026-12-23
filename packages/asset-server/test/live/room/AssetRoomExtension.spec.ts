// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";
import { MessageParser } from "@jolly-pixel/network";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  ASSET_ROOM_DELETED,
  ASSET_ROOM_REJECTED,
  AssetRoomExtension,
  type AssetLiveProtocol,
  type AssetRelay
} from "#src/index.ts";
import {
  commandRoom,
  type RoomCommand
} from "../../helpers/live/commandRoom.ts";
import { counterSnapshotSchema } from "../../helpers/protocols.ts";
import {
  counterRoomBinding,
  counterRoomCommands
} from "../../helpers/rooms.ts";

describe("AssetRoomExtension — protocols", () => {
  test("takes its id, name and events from the binding, and declares its notices", () => {
    const { extension } = commandRoom();
    const { inbound, outbound } = extension.protocols;

    assert.strictEqual(extension.id, "counter:asset-1");
    assert.strictEqual(extension.name, "counter");
    assert.deepEqual(inbound?.events, [
      "increment",
      "subscribe-parts",
      "unsubscribe-parts",
      "inline-snapshot"
    ]);
    assert.ok(outbound);
    const parser = new MessageParser(outbound);
    assert.ok(parser.parse({ type: ASSET_ROOM_DELETED }).ok);
    assert.ok(parser.parse({ type: ASSET_ROOM_REJECTED, reason: "disk full" }).ok);
    assert.ok(!parser.parse({ type: ASSET_ROOM_REJECTED }).ok);
  });

  test("refuses a relay declared by its schemas or its handler alone", () => {
    const nudge = z.object({ action: z.literal("nudge") });
    const relay: AssetRelay<z.infer<typeof nudge>> = {
      receive: () => assert.fail("no relay message reaches a refused room")
    };
    const commands = counterRoomCommands<RoomCommand>();
    const live: AssetLiveProtocol<RoomCommand> = {
      snapshotSchema: counterSnapshotSchema,
      snapshot: () => null,
      arbitrate: () => null
    };
    const events: EventStore.EventWriter = {
      append: () => assert.fail("nothing is appended")
    };

    assert.throws(
      () => new AssetRoomExtension(
        counterRoomBinding(),
        { ...commands, relay: { inbound: [nudge], outbound: [] } },
        live,
        events
      ),
      { name: "TypeError", message: /schemas but no live\(\)\.relay/ }
    );
    assert.throws(
      () => new AssetRoomExtension(counterRoomBinding(), commands, { ...live, relay }, events),
      { name: "TypeError", message: /live\(\)\.relay but no commands\.relay schemas/ }
    );
  });
});

describe("AssetRoomExtension — commands", () => {
  test("appends and broadcasts the command as the sender, whatever clientId it claims", async() => {
    const room = commandRoom();

    await room.send("alice", { clientId: "bob" });

    const command = { action: "increment", clientId: "alice" };
    assert.partialDeepStrictEqual(room.log, [
      {
        assetType: "counter",
        assetId: "asset-1",
        eventType: "counter.command",
        eventData: command,
        actor: { type: "user", id: "alice-subject" }
      }
    ]);
    assert.deepEqual(room.broadcasts, [{ type: "command", data: command, version: 1 }]);
    assert.deepEqual(room.direct, []);
  });

  test("clamps a timestamp ahead of the server clock", async(t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 5_000 });
    const room = commandRoom();

    await room.send("alice", { timestamp: 9_000 });
    await room.send("alice", { timestamp: 1_000 });

    assert.deepEqual(
      room.log.map(({ eventData }) => (eventData as RoomCommand).timestamp),
      [5_000, 1_000]
    );
  });

  test("arbitrates a command only once the previous one is stored and committed", async() => {
    const steps: string[] = [];
    const room = commandRoom({
      protocol: {
        arbitrate: (command) => {
          steps.push(`arbitrate ${command.seq}`);

          return {
            command,
            commit: (version) => steps.push(`commit ${version}`)
          };
        }
      }
    });

    await Promise.all([
      room.send("alice", { seq: 1 }),
      room.send("bob", { seq: 2 })
    ]);

    assert.deepEqual(steps, ["arbitrate 1", "commit 1", "arbitrate 2", "commit 2"]);
  });

  test("a failed append neither commits nor broadcasts, and resyncs the author", async() => {
    const room = commandRoom({
      appendError: "disk full",
      protocol: {
        arbitrate: (command) => {
          return {
            command,
            commit: () => assert.fail("a failed append is not committed")
          };
        }
      }
    });

    await room.send("alice");

    assert.deepEqual(room.broadcasts, []);
    assert.deepEqual(room.direct, [
      { clientId: "alice", payload: { type: ASSET_ROOM_REJECTED, reason: "disk full" } },
      { clientId: "alice", payload: { type: "snapshot", data: { value: 0 }, version: 0 } }
    ]);
  });
});

describe("AssetRoomExtension — reload and deletion", () => {
  test("a reload tells the protocol, then broadcasts a snapshot acknowledging every member", async() => {
    const broadcastsSeen: number[] = [];
    const room = commandRoom({
      protocol: {
        reloaded: () => broadcastsSeen.push(room.broadcasts.length)
      }
    });
    await room.extension.reload();
    assert.deepEqual(room.broadcasts, [], "a room nobody joined");

    await room.join("alice");
    await room.send("bob", { seq: 3 });
    await room.send("alice", { seq: 5 });
    await room.extension.reload();

    assert.deepEqual(broadcastsSeen, [0, 2]);
    assert.deepEqual(room.broadcasts.slice(2), [
      { type: "snapshot", data: { value: 2 }, version: 2, acks: { bob: 3, alice: 5 } }
    ]);
  });

  test("a deleted room notifies its members once, then answers joins only with the notice", async() => {
    const room = commandRoom({
      protocol: {
        reloaded: () => assert.fail("a deleted room does not reload")
      }
    });
    await room.join("alice");

    room.extension.markDeleted();
    room.extension.markDeleted();
    await room.extension.reload();
    await room.send("alice");
    await room.extension.onResync("alice", room.context);

    assert.strictEqual(room.extension.deleted, true);
    assert.deepEqual(room.broadcasts, [{ type: ASSET_ROOM_DELETED }]);
    assert.deepEqual(room.direct, []);
    assert.deepEqual(room.log, []);
    assert.deepEqual(await room.join("bob"), [{ type: ASSET_ROOM_DELETED }]);
  });
});
