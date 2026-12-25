// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import {
  ChunkCoord,
  TileCoord,
  type ChunkContents
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type { TerrainCommand } from "#src/index.ts";
import type { TerrainDocument } from "#src/network/client.ts";
import { gridPeers } from "../helpers/peers.ts";
import {
  heights,
  tileHeights
} from "../helpers/terrain.ts";

// CONSTANTS
const kNear = new ChunkCoord(1, 0);
const kFar = new ChunkCoord(12, 0);
const kAbsent = new ChunkCoord(40, 0);
const kInnerTile = 5;

async function readChunks(
  document: TerrainDocument,
  coords: readonly ChunkCoord[]
): Promise<ChunkContents[]> {
  const contents: ChunkContents[] = [];
  for await (const chunk of document.stream.read(coords)) {
    contents.push(chunk);
  }

  return contents;
}

describe("chunk reads", () => {
  test("reading returns loaded and unloaded chunks, and leaves an unloaded one unsubscribed", async(t) => {
    const { join, settle } = await gridPeers(t, { width: kFar.x + 1, chunkHeights: heights });
    const near = await join("A");
    const far = await join("B", { streamCentre: kFar });

    const reading = readChunks(near.document, [kNear, kFar, kAbsent]);
    await setImmediate();
    await settle();
    const [nearChunk, farChunk, ...others] = await reading;

    assert.equal(nearChunk.coord.key, kNear.key);
    assert.equal(nearChunk.heights[0], kNear.x);
    assert.equal(farChunk.coord.key, kFar.key);
    assert.equal(farChunk.heights[0], kFar.x);
    assert.equal(others.length, 0);
    assert.equal(near.document.terrain.has(kFar), false);

    const received: TerrainCommand[] = [];
    near.document.on("change", ({ command }) => received.push(command));
    far.document.patch("heights", [{
      tile: TileCoord.fromIndex(kFar, kInnerTile),
      heights: tileHeights(30)
    }]);
    await settle();
    assert.deepEqual(
      received.map((command) => [command.action, "tiles" in command ? command.tiles.length : null]),
      [["heights-patched", 0]]
    );
    assert.equal(near.document.terrain.has(kFar), false);
    assert.equal(Math.max(...(near.document.terrain.overview.samples(kFar) ?? [])), 30);
  });
});
