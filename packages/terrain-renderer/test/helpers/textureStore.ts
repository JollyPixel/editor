// Import Internal Dependencies
import {
  ChunkCoord,
  Terrain
} from "#src/index.ts";
import {
  ChunkTextureStore,
  lookupSlot,
  type ChunkTextureStoreOptions
} from "#src/view/textures/ChunkTextureStore.ts";
import { buildHeights } from "./terrain.ts";

export function storeSetup(
  options?: ChunkTextureStoreOptions
) {
  const terrain = new Terrain();
  const store = new ChunkTextureStore(terrain, options);

  return {
    terrain,
    store,
    add(
      x: number,
      z: number,
      base = 0
    ): ChunkCoord {
      const coord = new ChunkCoord(x, z);
      terrain.addChunk(coord, { heights: buildHeights((localX, localZ) => base + localX + localZ * 0.01) });
      store.chunkAdded(coord);

      return coord;
    }
  };
}

export function lookupEntry(
  store: ChunkTextureStore,
  coord: ChunkCoord
): number[] {
  const slot = lookupSlot(coord) * 4;

  return [...(store.lookup.image.data as Float32Array).subarray(slot, slot + 4)];
}

export function findLayers(
  store: ChunkTextureStore,
  ...coords: ChunkCoord[]
): Set<number | undefined> {
  return new Set(coords.map((coord) => store.layer(coord)));
}
