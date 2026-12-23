// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  packVoxel,
  type VoxelLayer
} from "../../../../src/document/world/index.ts";
import {
  LayerChunkCache
} from "../../../../src/view/meshing/neighbourhood/LayerChunkCache.ts";
import { makeLayer } from "../../../helpers/world.ts";

// CONSTANTS
const kChunkSize = 4;
const kWindowSize = (kChunkSize + 2) ** 3;

function makeCache(
  layer: VoxelLayer,
  window: Int32Array | null
): LayerChunkCache {
  return new LayerChunkCache({
    layer,
    chunkSize: kChunkSize,
    minWx: -1,
    minWy: -1,
    minWz: -1,
    window
  });
}

describe("LayerChunkCache", () => {
  it("answers through its window exactly like direct lookups", () => {
    const stale = new Int32Array(kWindowSize).fill(packVoxel(9, 0));
    for (const position of [{ x: 0, y: 0, z: 0 }, { x: 1, y: -2, z: 3 }]) {
      const layer = makeLayer({ position, chunkSize: kChunkSize });
      for (let cell = 0; cell < 12 ** 3; cell++) {
        const [x, y, z] = [cell % 12, Math.floor(cell / 12) % 12, Math.floor(cell / 144)]
          .map((value) => value - 3);
        if (((x * 7) + (y * 3) + (z * 5)) % 4 === 0) {
          layer.writePackedAt({ x, y, z }, packVoxel(1 + ((x + y + z) & 3), 0));
        }
      }
      const direct = makeCache(layer, null);
      const windowed = makeCache(layer, stale);
      for (let read = 0; read < 2 * (11 ** 3); read++) {
        const cell = read % (11 ** 3);
        const [x, y, z] = [cell % 11, Math.floor(cell / 11) % 11, Math.floor(cell / 121)]
          .map((value) => value - 3);
        assert.equal(windowed.packedAt(x, y, z), direct.packedAt(x, y, z), `(${x}, ${y}, ${z})`);
        assert.equal(direct.packedAt(x, y, z), layer.packedAt({ x, y, z }), `(${x}, ${y}, ${z})`);
      }
    }
  });

  it("rejects a window smaller than the padded chunk", () => {
    const layer = makeLayer({ chunkSize: kChunkSize });
    layer.writePackedAt({ x: 0, y: 0, z: 0 }, packVoxel(1, 0));
    assert.throws(
      () => makeCache(layer, new Int32Array(8)).packedAt(0, 0, 0),
      RangeError
    );
  });
});
