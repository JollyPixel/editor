// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import {
  ChunkTextureStore,
  lookupSlot
} from "#src/view/textures/ChunkTextureStore.ts";
import { apronTexel } from "./apron.ts";

export function rampHeights(
  base: number
): Float32Array {
  const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
  for (let localZ = 0; localZ < CHUNK_SAMPLES; localZ++) {
    for (let localX = 0; localX < CHUNK_SAMPLES; localX++) {
      heights[localZ * CHUNK_SAMPLES + localX] = base + localX + localZ * 0.01;
    }
  }

  return heights;
}

export function textureStoreSetup() {
  const terrain = new Terrain();
  const store = new ChunkTextureStore(terrain);

  return {
    terrain,
    store,
    add(
      x: number,
      z: number,
      base = 0
    ) {
      const coord = new ChunkCoord(x, z);
      terrain.addChunk(coord, { heights: rampHeights(base) });
      store.chunkAdded(coord);

      return coord;
    },
    remove(x: number, z: number) {
      const coord = new ChunkCoord(x, z);
      terrain.removeChunk(coord);
      store.chunkRemoved(coord);
    },
    lookupEntry(coord: ChunkCoord) {
      const data = store.lookup.image.data;
      assert.ok(data instanceof Float32Array);

      return [...data.subarray(lookupSlot(coord) * 4, lookupSlot(coord) * 4 + 3)];
    },
    texel(
      x: number,
      z: number,
      localX: number,
      localZ: number
    ) {
      return apronTexel(store, new ChunkCoord(x, z), localX, localZ);
    },
    updatedLayers(...coords: ChunkCoord[]) {
      return {
        actual: [...store.heights.layerUpdates].sort(),
        expected: coords.map((coord) => {
          const layer = store.layer(coord);
          assert.ok(layer !== undefined);

          return layer;
        }).sort()
      };
    }
  };
}
