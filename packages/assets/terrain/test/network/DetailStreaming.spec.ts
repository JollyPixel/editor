// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CHUNK_SAMPLE_COUNT,
  CHUNK_SAMPLES,
  ChunkCoord,
  encodeHeightBytes,
  MAX_LOADED_CHUNKS,
  STREAM_CORE_RADIUS,
  STREAM_RADIUS
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { gridPeers } from "../helpers/peers.ts";
import {
  heights
} from "../helpers/terrain.ts";

// CONSTANTS
const kSpikeX = 20;

function spike(): Uint8Array {
  const samples = new Float32Array(CHUNK_SAMPLE_COUNT);
  samples[30 * CHUNK_SAMPLES + 30] = 80;

  return encodeHeightBytes(samples);
}

function rowPeers(
  t: TestContext,
  rows = 1,
  spiky: (x: number, z: number) => boolean = (x, z) => x === kSpikeX && z === 0
) {
  return gridPeers(t, {
    width: 30,
    rows,
    chunkHeights: (x, z) => (spiky(x, z) ? spike() : heights(0))
  });
}

function distance(
  from: ChunkCoord,
  to: ChunkCoord
): number {
  return Math.hypot(to.x - from.x, to.z - from.z);
}

describe("detail streaming", () => {
  test("a far chunk its overview misrepresents loads once its loss passes the thresholds", async(t) => {
    const { join, settle } = await rowPeers(t);
    const { document } = await join("A");
    const far = new ChunkCoord(kSpikeX, 0);

    assert.ok((document.terrain.overview.detail(far)?.height ?? 0) > 40);
    assert.equal(document.terrain.has(far), false);

    document.stream.detailThresholds = { height: 100, angle: 180 };
    await settle();
    assert.equal(document.terrain.has(far), false);

    document.stream.detailThresholds = { height: 10, angle: 180 };
    await settle();
    assert.equal(document.terrain.has(far), true);
    assert.equal(document.terrain.has(new ChunkCoord(kSpikeX + 1, 0)), false);

    document.stream.detailThresholds = { height: Infinity, angle: Infinity };
    await settle();
    assert.equal(document.terrain.has(far), false);
  });

  test("short of layers, far spikes take the place of flat chunks at the stream's edge", async(t) => {
    const centre = new ChunkCoord(12, 12);
    function beyondStream(
      x: number,
      z: number
    ): boolean {
      return distance(centre, new ChunkCoord(x, z)) > STREAM_RADIUS;
    }
    const { join, settle } = await rowPeers(t, 24, beyondStream);
    const { document } = await join("A", { streamCentre: centre });
    document.stream.detailThresholds = { height: 10, angle: 180 };
    await settle();
    const coords = [...document.terrain.overview.coords()];
    const ring = coords.filter((coord) => distance(centre, coord) > STREAM_CORE_RADIUS + 1 &&
      distance(centre, coord) <= STREAM_RADIUS);
    const core = coords.filter((coord) => distance(centre, coord) <= STREAM_CORE_RADIUS);

    assert.ok(core.every((coord) => document.terrain.has(coord)));
    assert.ok(ring.every((coord) => !document.terrain.has(coord)));
    assert.equal(document.terrain.has(new ChunkCoord(centre.x + STREAM_RADIUS + 1, centre.z)), true);
    assert.equal(document.terrain.size, MAX_LOADED_CHUNKS);

    document.stream.capacity = MAX_LOADED_CHUNKS * 3;
    await settle();
    assert.ok(ring.every((coord) => document.terrain.has(coord)));
    assert.ok(document.terrain.size > MAX_LOADED_CHUNKS * 2);
    assert.throws(() => {
      document.stream.capacity = 0;
    }, RangeError);
  });

  test("a far peer learns the new loss of a chunk edited out of its stream", async(t) => {
    const { send, join, settle } = await rowPeers(t);
    const { document } = await join("A");
    const far = new ChunkCoord(kSpikeX + 2, 0);
    assert.equal(document.terrain.overview.detail(far)?.height, 0);

    await send("X", { action: "tier-changed", x: far.x, z: far.z, tier: 1, heights: spike() });
    await settle();

    assert.ok((document.terrain.overview.detail(far)?.height ?? 0) > 40);
  });
});
