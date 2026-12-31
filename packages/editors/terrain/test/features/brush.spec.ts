// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ChunkCoord,
  TileCoord
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  BLEND_RATE,
  MAX_FRAME_TIME,
  RAISE_RATE,
  stampStrength
} from "#src/features/brush/model/brushRate.ts";
import {
  decodeBrushRing,
  sameBrushRing
} from "#src/features/brush/model/brushRingPresence.ts";
import {
  COMMIT_CHUNKS,
  COMMIT_CHUNKS_INTERVAL,
  COMMIT_INTERVAL,
  CommitCadence
} from "#src/features/brush/model/CommitCadence.ts";
import {
  StampSpacer,
  type GroundPoint
} from "#src/features/brush/model/StampSpacer.ts";
import { BRUSH_SIZE } from "#src/state/SculptSettings.ts";

// CONSTANTS
const kRing = {
  x: -12.5,
  z: 40,
  radius: 8,
  innerRadius: 4
};

function touchedCadence(
  chunks: number
): CommitCadence {
  const cadence = new CommitCadence();
  cadence.tick(COMMIT_INTERVAL);
  for (let chunk = 0; chunk < chunks; chunk++) {
    const coord = new ChunkCoord(chunk, 0);
    cadence.touch([TileCoord.fromIndex(coord, 0), TileCoord.fromIndex(coord, 1)]);
  }

  return cadence;
}

describe("stampStrength", () => {
  test("a frame shares its rate between its stamps, up to the frame cap", () => {
    assert.equal(stampStrength("raise", 0.5, 0.016, 1), 0.5 * RAISE_RATE * 0.016);
    assert.equal(stampStrength("raise", 0.5, 0.016, 4), 0.5 * RAISE_RATE * 0.004);
    assert.equal(stampStrength("raise", 1, 2, 1), RAISE_RATE * MAX_FRAME_TIME);
    assert.equal(stampStrength("flatten", 1, 2, 1), BLEND_RATE * MAX_FRAME_TIME);
    assert.equal(stampStrength("flatten", 1, 0.01, 2), BLEND_RATE * 0.005);
  });
});

describe("StampSpacer", () => {
  test("stamps land every spacing along the path, however the moves split it", () => {
    for (const splits of [[10], [0, 0.3, 0.3, 4, 0.05, 5.35], [1.25, 1.25, 1.25, 6.25]]) {
      const spacer = new StampSpacer({ x: 0, z: 0 });
      const stamps: GroundPoint[] = [];
      let x = 0;
      for (const step of splits) {
        x += step;
        stamps.push(...spacer.moveTo({ x: x * 0.6, z: x * 0.8 }, 1.25));
      }

      assert.equal(stamps.length, 8, `splits ${splits}`);
      stamps.forEach((point, index) => {
        assert.ok(Math.abs(Math.hypot(point.x, point.z) - (index + 1) * 1.25) < 1e-9);
      });
    }
  });

  test("the distance short of a stamp carries over a turn", () => {
    const spacer = new StampSpacer({ x: 0, z: 0 });

    assert.deepEqual(spacer.moveTo({ x: 1.5, z: 0 }, 2), []);
    assert.deepEqual(spacer.moveTo({ x: 1.5, z: 1 }, 2), [{ x: 1.5, z: 0.5 }]);
  });
});

describe("CommitCadence", () => {
  test("a commit waits for the first touch, then for less time once enough chunks are touched", () => {
    for (const [chunks, interval] of [
      [1, COMMIT_INTERVAL],
      [COMMIT_CHUNKS - 1, COMMIT_INTERVAL],
      [COMMIT_CHUNKS, COMMIT_CHUNKS_INTERVAL]
    ]) {
      const cadence = touchedCadence(chunks);
      cadence.tick(interval / 2);
      assert.equal(cadence.due, false, `${chunks} chunks`);
      cadence.tick(interval / 2);
      assert.equal(cadence.due, true, `${chunks} chunks`);
    }
  });
});

describe("brush ring presence", () => {
  test("decodes a published ring and the null of a peer that stopped aiming, and drops broken rings", () => {
    for (const value of [kRing, { ...kRing, innerRadius: null }, null]) {
      assert.deepEqual(decodeBrushRing(JSON.parse(JSON.stringify(value))), value);
    }
    for (const value of [
      "ring",
      { ...kRing, x: "0" },
      { ...kRing, z: Infinity },
      { ...kRing, radius: BRUSH_SIZE.max + 1 },
      { ...kRing, radius: BRUSH_SIZE.min / 2, innerRadius: null },
      { ...kRing, innerRadius: 9 },
      { ...kRing, innerRadius: -1 },
      { ...kRing, innerRadius: undefined }
    ]) {
      assert.equal(decodeBrushRing(value), undefined, JSON.stringify(value));
    }
  });

  test("two rings are the same when every field is", () => {
    assert.equal(sameBrushRing(kRing, { ...kRing }), true);
    assert.equal(sameBrushRing(null, null), true);
    assert.equal(sameBrushRing(kRing, null), false);
    for (const key of ["x", "z", "radius", "innerRadius"]) {
      assert.equal(sameBrushRing(kRing, { ...kRing, [key]: 1 }), false, key);
    }
  });
});
