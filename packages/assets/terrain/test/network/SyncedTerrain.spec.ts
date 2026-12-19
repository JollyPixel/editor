// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { mockAssetRoom } from "@jolly-pixel/asset-server/testing";
import {
  ChunkCoord,
  HOLE_BYTES,
  OVERVIEW_SAMPLE_COUNT,
  SPLAT_TEXEL_COUNT,
  TileCoord,
  encodeHeightBytes,
  SplatTexels,
  type TerrainManifest
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  TILE_COMMANDS,
  type TerrainNetworkCommand
} from "#src/index.ts";
import { terrainDocumentKind } from "#src/network/client.ts";
import {
  heights,
  networkCommand,
  tileHeights
} from "../helpers/terrain.ts";

// CONSTANTS
const kNear = new ChunkCoord(0, 0);
const kFar = new ChunkCoord(20, 0);
const kTile = new TileCoord(kNear, 1, 1);

function joinedPeer() {
  const room = mockAssetRoom<TerrainNetworkCommand, TerrainManifest>("A");
  const { document } = terrainDocumentKind().syncDocument(room);
  document.stream.follow(kNear);

  return {
    room,
    document,
    deliver: async(...messages: unknown[]) => {
      for (const message of messages) {
        room.receive(message as never);
      }
      await setImmediate();
    }
  };
}

function manifest(
  version: number
): unknown {
  const overview = encodeHeightBytes(new Float32Array(OVERVIEW_SAMPLE_COUNT).fill(2));

  return {
    type: "snapshot",
    data: { chunks: [{ x: kNear.x, z: kNear.z, overview }, { x: kFar.x, z: kFar.z, overview }] },
    version
  };
}

function parts(
  version: number,
  height: number
): unknown {
  return {
    type: "parts",
    version,
    parts: { "0_0": heights(height) }
  };
}

function sculpt(
  version: number,
  height: number
): unknown {
  return {
    type: "command",
    data: networkCommand(
      {
        action: "heights-patched",
        tiles: [TILE_COMMANDS.heights.encode({ tile: kTile, heights: tileHeights(height) })]
      },
      { clientId: "B" }
    ),
    version
  };
}

describe("SyncedTerrain", () => {
  test("a snapshot shows overviews, then loads the chunks within the stream as they arrive", async() => {
    const { room, document, deliver } = joinedPeer();

    await deliver(manifest(1));
    assert.deepEqual(room.sent, [{ action: "subscribe-parts", parts: ["0_0", "0_0_splat", "0_0_holes"] }]);
    assert.deepEqual([document.terrain.knows(kNear), document.terrain.knows(kFar)], [true, true]);
    assert.equal(document.terrain.size, 0);

    await deliver(parts(1, 4));
    const chunk = document.terrain.chunk(kNear);
    assert.ok(chunk);
    assert.equal(chunk.height(0, 0), 4);
    assert.equal(document.terrain.has(kFar), false);
  });

  test("a later snapshot waits for the subscribed chunks, then replays the held messages", async() => {
    const { room, document, deliver } = joinedPeer();
    await deliver(manifest(1));
    await deliver(parts(1, 4));

    await deliver(manifest(3));
    await deliver(sculpt(4, 9));
    const terrainChunk = document.terrain.chunk(kNear);
    assert.ok(terrainChunk);
    assert.equal(terrainChunk.height(0, 0), 4);
    await deliver(parts(3, 7));

    const chunk = document.terrain.chunk(kNear);
    assert.ok(chunk);
    assert.equal(chunk.height(0, 0), 7);
    assert.deepEqual(chunk.tileHeights(kTile.x, kTile.z), tileHeights(9));
    assert.equal(room.sent.length, 1);
  });

  test("a chunk subscribed while a snapshot is held loads once the snapshot is delivered", async() => {
    const { document, deliver } = joinedPeer();
    await deliver(manifest(1));
    await deliver(parts(1, 4));

    await deliver(manifest(3));
    document.stream.follow(kFar);
    await deliver({ type: "parts", version: 3, parts: { "20_0": heights(6) } });
    await deliver(parts(3, 7));

    assert.equal(document.terrain.chunk(kFar)?.height(0, 0), 6);
    assert.equal(document.terrain.has(kNear), false);
  });

  test("splat and hole parts that arrive before their heights are applied when the chunk loads", async() => {
    const { document, deliver } = joinedPeer();
    await deliver(manifest(1));

    const splat = SplatTexels.uniform(SPLAT_TEXEL_COUNT, 5).encode();
    const holes = new Uint8Array(HOLE_BYTES).fill(0xff);
    await deliver({ type: "parts", version: 1, parts: { "0_0_splat": splat, "0_0_holes": holes } });
    assert.equal(document.terrain.has(kNear), false);
    await deliver(parts(1, 4));

    const chunk = document.terrain.chunk(kNear);
    assert.ok(chunk);
    assert.equal(chunk.holes.isHole(10, 10), true);
    assert.equal(chunk.splat.dominantSlot(10, 10), 5);
    const materials = document.terrain.overview.materials(kNear);
    assert.ok(materials);
    assert.ok(materials.every((slot) => slot === 5));
  });

  test("a new connection subscribes again to the chunks the stream follows", async() => {
    const { room, deliver } = joinedPeer();
    await deliver(manifest(1));
    room.sent.splice(0);

    Object.assign(room, { clientId: "A-2" });
    room.emit("sync", { self: "A-2", clientIds: ["A-2"] });

    assert.deepEqual(room.sent, [{ action: "subscribe-parts", parts: ["0_0", "0_0_splat", "0_0_holes"] }]);
  });

  test("a snapshot that arrives while the previous one waits replaces it", async() => {
    const { document, deliver } = joinedPeer();
    await deliver(manifest(1), parts(1, 4));

    await deliver(manifest(3), sculpt(4, 9), manifest(5));
    assert.equal(document.terrain.chunk(kNear)?.height(0, 0), 4);
    await deliver(parts(5, 7));

    const chunk = document.terrain.chunk(kNear);
    assert.ok(chunk);
    assert.equal(chunk.height(0, 0), 7);
    assert.deepEqual(chunk.tileHeights(kTile.x, kTile.z), tileHeights(7));
  });
});
