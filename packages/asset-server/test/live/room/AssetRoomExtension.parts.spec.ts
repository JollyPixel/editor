// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ASSET_PART_ID_MAX_LENGTH,
  ASSET_ROOM_MAX_PARTS_PER_MESSAGE,
  ASSET_ROOM_MAX_SUBSCRIBED_PARTS,
  partRequests
} from "#src/index.ts";
import { ACTOR } from "../../helpers/backend.ts";
import { bytes } from "../../helpers/bytes.ts";
import { liveTileHandler } from "../../helpers/kinds.ts";
import { roomHarness } from "../../helpers/live/roomHarness.ts";

async function tilesRoom(
  members: string[],
  compressCommands = false
) {
  const harness = await roomHarness({
    extraHandlers: [liveTileHandler(compressCommands)],
    asset: { kind: "tiles", path: "w.tiles" }
  });
  for (const clientId of members) {
    await harness.join(clientId);
  }

  return Object.assign(harness, {
    subscribe: (clientId: string, ...parts: string[]) => harness.send(
      clientId,
      { action: "subscribe-parts", parts }
    ),
    paint: (tile: string) => harness.send("A", { action: "paint", tile, value: "sand" }),
    actions: (clientId: string) => harness.payloads(clientId)
      .map((payload) => (payload as { data?: { action?: string; }; }).data?.action)
      .filter((action) => action !== undefined)
  });
}

describe("AssetRoomExtension — parts", () => {
  test("parts messages and commands each follow their compress option", async() => {
    for (const compressCommands of [false, true]) {
      await using room = await tilesRoom(["A"], compressCommands);

      await room.subscribe("A", "a");
      await room.paint("a");

      const client = room.clients.get("A");
      assert.deepEqual(
        client?.sendOptions.slice(-2).map((options) => options?.compress === true),
        [true, compressCommands]
      );
      assert.partialDeepStrictEqual(room.payloads("A").slice(-2), [
        { type: "parts" },
        { type: "command" }
      ]);
    }
  });

  test("a subscription answers with its parts at the room version, unless an ID is invalid", async() => {
    await using room = await tilesRoom(["A"]);

    for (const refused of ["__proto__", "a".repeat(ASSET_PART_ID_MAX_LENGTH + 1)]) {
      await room.subscribe("A", "a", refused);
    }
    assert.strictEqual(room.payloads("A").length, 1);

    await room.subscribe("A", "a", "z");
    assert.deepEqual(room.payloads("A").slice(1), [
      { type: "parts", version: 1, parts: { a: "grass", z: null } }
    ]);
  });

  test("a subscription past the member's part cap is rejected and keeps the earlier ones", async() => {
    await using room = await tilesRoom(["A", "B"]);
    const partIds = Array.from(
      { length: ASSET_ROOM_MAX_SUBSCRIBED_PARTS + 1 },
      (_, index) => `p${index}`
    );
    const requests = partRequests("subscribe-parts", partIds);
    assert.deepEqual(requests.flatMap(({ parts }) => parts), partIds);
    assert.ok(requests.every(({ parts }) => parts.length <= ASSET_ROOM_MAX_PARTS_PER_MESSAGE));

    for (const request of requests) {
      await room.send("A", request);
    }
    await room.subscribe("A", "p0");
    await room.send("B", { action: "paint", tile: "p0", value: "sand" });
    await room.send("B", { action: "paint", tile: partIds.at(-1), value: "sand" });

    assert.partialDeepStrictEqual(room.payloads("A").slice(requests.length), [
      { type: "rejected" },
      { type: "parts", version: 1, parts: { p0: null } },
      { type: "command", data: { tile: "p0" } }
    ]);
    assert.strictEqual(room.payloads("A").length, requests.length + 3);
  });

  test("a command reaches its author and its subscribers, others get its outside form", async() => {
    await using room = await tilesRoom(["A", "B", "C"]);
    await room.subscribe("B", "b");

    await room.paint("b");
    await room.send("A", { action: "erase", tile: "a" });
    await room.send("B", { action: "unsubscribe-parts", parts: ["b"] });
    await room.paint("b");

    assert.deepEqual(room.actions("A"), ["paint", "erase", "paint"]);
    assert.deepEqual(room.actions("B"), ["paint", "erase"]);
    assert.deepEqual(room.actions("C"), ["erase"]);

    await room.subscribe("C", "b");
    await room.leave("C");
    await room.join("C");
    await room.paint("b");
    assert.deepEqual(room.actions("C"), [], "a member that joined again");
  });

  test("a reload sends each member its subscribed parts after the snapshot", async() => {
    await using room = await tilesRoom(["A", "B"]);
    await room.subscribe("A", "a");

    (await room.sync.writer.update({
      assetId: room.assetId,
      data: bytes("a"),
      parts: new Map([["a", bytes("lava")]]),
      actor: ACTOR
    })).unwrap();

    const snapshot = { type: "snapshot", data: ["a"], version: 2 };
    assert.deepEqual(room.payloads("A").slice(2), [
      snapshot,
      { type: "parts", version: 2, parts: { a: "lava" } }
    ]);
    assert.deepEqual(room.payloads("B").slice(1), [snapshot]);
  });

  test("a tag room sends every tagged part after its snapshot", async() => {
    await using room = await tilesRoom([]);

    await room.join("A", await room.tag("v1"));

    assert.deepEqual(room.payloads("A"), [
      { type: "snapshot", data: ["a"], version: 1 },
      { type: "parts", version: 1, parts: { a: "grass" } }
    ]);
  });
});
