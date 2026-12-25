// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

// Import Third-party Dependencies
import { once } from "@openally/emitt";
import {
  CATALOG_APPLIED,
  CATALOG_DELETE,
  CATALOG_REJECTED,
  CATALOG_RENAME,
  CATALOG_REPLACE,
  CATALOG_RESTORE,
  CATALOG_ROOM,
  CatalogClient,
  CatalogRejectedError,
  CatalogUnavailableError,
  type CatalogCommand
} from "@jolly-pixel/asset-server/client";
import type { RoomRights } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { CatalogShare } from "#src/shell/catalog/CatalogShare.ts";
import { ShellCatalog } from "#src/shell/catalog/ShellCatalog.ts";
import {
  FakeClient,
  changedMessage,
  record,
  snapshotMessage
} from "../../helpers/rooms.ts";

async function sharedCatalog(
  rights: RoomRights = {}
) {
  const client = new FakeClient();
  const opening = CatalogShare.open(client);
  const room = client.fakeRoom(CATALOG_ROOM);
  room.rights = {
    [CATALOG_RENAME]: "write",
    [CATALOG_DELETE]: "write",
    [CATALOG_REPLACE]: "write",
    ...rights
  };
  room.receive(snapshotMessage(
    [record("map", "voxelmap")],
    { map: [{ id: "grass", kind: "pixelart" }] }
  ));
  const share = await opening;
  const connector = new MessageChannel();
  const stop = share.serve(connector.port1);
  const frame = await CatalogClient.connect(
    new ShellCatalog(connector.port2),
    { timeoutMs: 1_000 }
  );

  return {
    room,
    stop,
    frame,
    [Symbol.dispose]: () => {
      frame.dispose();
      stop();
      share.dispose();
      connector.port2.close();
    }
  };
}

async function sentCommand(
  sent: unknown[]
): Promise<CatalogCommand> {
  while (sent.length === 0) {
    await setTimeout(1);
  }

  return sent.shift() as CatalogCommand;
}

describe("CatalogShare", () => {
  test("destroys the client when the catalog does not answer in time", async() => {
    const client = new FakeClient();

    await assert.rejects(
      CatalogShare.open(client, { timeoutMs: 1 }),
      CatalogUnavailableError
    );
    assert.strictEqual(client.destroyed, true);
  });

  test("a frame catalog opens on the shell catalog state and follows its changes until stopped", async() => {
    using shared = await sharedCatalog();
    const { frame, room } = shared;

    assert.deepEqual(frame.record("map"), record("map", "voxelmap"));
    assert.deepEqual(frame.dependencies.toJSON(), { map: [{ id: "grass", kind: "pixelart" }] });
    assert.strictEqual(room.joins, 1);

    const changed = once(frame, "change");
    room.receive(changedMessage("grass", record("grass", "pixelart")));
    await changed;
    assert.deepEqual(frame.record("grass"), record("grass", "pixelart"));

    shared.stop();
    room.receive(changedMessage("stone", record("stone", "pixelart")));
    await setTimeout(10);
    assert.strictEqual(frame.record("stone"), undefined);
  });

  test("sends frame commands through the shell room and routes each answer back", async() => {
    using shared = await sharedCatalog();
    const { frame, room } = shared;

    const renaming = frame.rename("map", "world.voxelmap");
    const { type, requestId } = await sentCommand(room.sent);
    assert.strictEqual(type, CATALOG_RENAME);
    room.receive({ type: CATALOG_APPLIED, requestId, command: type, applied: 1 });
    await renaming;

    const removing = frame.remove("map");
    const removal = await sentCommand(room.sent);
    room.receive({
      type: CATALOG_REJECTED,
      requestId: removal.requestId,
      command: removal.type,
      reason: "denied"
    });
    await assert.rejects(removing, CatalogRejectedError);

    const replacing = frame.replace("map", new Uint8Array([1]));
    const replacement = await sentCommand(room.sent);
    room.deny(replacement.type, { requestId: replacement.requestId });
    await assert.rejects(replacing, {
      name: "CatalogRejectedError",
      command: CATALOG_REPLACE
    });
  });

  test("a frame catalog follows the catalog rights of the shell member", async() => {
    using shared = await sharedCatalog({ [CATALOG_REPLACE]: "read" });
    const { frame, room } = shared;
    assert.strictEqual(frame.can(CATALOG_REPLACE), false);
    assert.strictEqual(frame.can(CATALOG_RENAME), true);
    assert.strictEqual(frame.can(CATALOG_RESTORE), false);

    const changed = once(frame, "rights");
    room.changeRights({ [CATALOG_REPLACE]: "write" });
    await changed;

    assert.strictEqual(frame.can(CATALOG_REPLACE), true);
  });
});
