// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import type { Terrain } from "#src/terrain/Terrain.ts";
import {
  TILE_SAMPLE_COUNT,
  TileCoord
} from "#src/terrain/grid/TileCoord.ts";
import { ChunkTextureStore } from "#src/view/textures/ChunkTextureStore.ts";
import {
  APRON_MARGIN,
  APRON_SIZE,
  APRON_TEXELS
} from "#src/view/textures/heightApron.ts";
import {
  randomInteger,
  type Random
} from "./random.ts";

export function rebuildStore(
  terrain: Terrain
): ChunkTextureStore {
  const store = new ChunkTextureStore(terrain);
  for (const chunk of terrain.chunks()) {
    store.chunkAdded(chunk.coord);
  }
  store.overviewChanged([...terrain.overview.coords()].filter((coord) => !terrain.has(coord)));

  return store;
}

export function knownFlags(
  store: ChunkTextureStore
): number[] {
  const data = store.lookup.image.data;
  assert.ok(data instanceof Float32Array);

  return Array.from({ length: data.length / 4 }, (_, slot) => data[slot * 4 + 3]);
}

export function apronSamples(
  store: ChunkTextureStore,
  coord: ChunkCoord
): Float32Array {
  const data = store.heights.image.data;
  assert.ok(data instanceof Float32Array);
  const layer = store.layer(coord);
  assert.ok(layer !== undefined);

  return data.slice(layer * APRON_TEXELS, (layer + 1) * APRON_TEXELS);
}

export function apronTexel(
  store: ChunkTextureStore,
  coord: ChunkCoord,
  localX: number,
  localZ: number
): number {
  return apronSamples(store, coord)[(localZ + APRON_MARGIN) * APRON_SIZE + localX + APRON_MARGIN];
}

export function sampledApron(
  terrain: Terrain,
  coord: ChunkCoord
): Float32Array {
  const origin = coord.originSample;
  const apron = new Float32Array(APRON_TEXELS);
  for (let localZ = -APRON_MARGIN; localZ < CHUNK_SAMPLES + APRON_MARGIN; localZ++) {
    for (let localX = -APRON_MARGIN; localX < CHUNK_SAMPLES + APRON_MARGIN; localX++) {
      apron[(localZ + APRON_MARGIN) * APRON_SIZE + localX + APRON_MARGIN] =
        terrain.sampleAt(origin.x + localX, origin.z + localZ);
    }
  }

  return apron;
}

export function applyRandomEdit(
  random: Random,
  terrain: Terrain,
  store: ChunkTextureStore
): string {
  const chunks = [...terrain.chunks()];
  const unloaded = [...terrain.overview.coords()].filter((coord) => !terrain.has(coord));
  const action = randomInteger(random, 0, 5);
  if (action === 4 && chunks.length > 1) {
    const { coord } = chunks[randomInteger(random, 0, chunks.length - 1)];
    terrain.unloadChunk(coord);
    store.chunkRemoved(coord);

    return `unload ${coord.key}`;
  }
  if (action === 5 && unloaded.length > 0) {
    const coord = unloaded[randomInteger(random, 0, unloaded.length - 1)];
    if (randomInteger(random, 0, 1) === 0) {
      terrain.loadChunk(coord, { heights: randomHeights(random) });
      store.chunkAdded(coord);

      return `load ${coord.key}`;
    }

    const tile = new TileCoord(coord, randomInteger(random, 0, 3), randomInteger(random, 0, 3));
    const heights = new Float32Array(TILE_SAMPLE_COUNT).map(() => randomInteger(random, -50, 50));
    terrain.writeOverviewTile(tile, heights);
    store.overviewChanged([coord]);

    return `overview ${tile.key}`;
  }
  if (action === 0 && chunks.length > 1) {
    const { coord } = chunks[randomInteger(random, 0, chunks.length - 1)];
    terrain.removeChunk(coord);
    store.chunkRemoved(coord);

    return `remove ${coord.key}`;
  }
  if (action === 1) {
    const tiles = Array.from({ length: randomInteger(random, 1, 4) }, () => {
      const { coord } = chunks[randomInteger(random, 0, chunks.length - 1)];
      const tile = new TileCoord(coord, randomInteger(random, 0, 3), randomInteger(random, 0, 3));
      const heights = new Float32Array(TILE_SAMPLE_COUNT).map(() => randomInteger(random, -50, 50));
      terrain.writeTile(tile, heights);

      return tile;
    });
    store.tilesChanged(tiles);

    return `edit ${tiles.map((tile) => tile.key).join(" ")}`;
  }

  const coord = new ChunkCoord(randomInteger(random, -1, 2), randomInteger(random, -1, 2));
  if (terrain.knows(coord)) {
    return "none";
  }
  terrain.addChunk(coord, { heights: action === 2 ? randomHeights(random) : undefined });
  store.chunkAdded(coord);

  return `add ${coord.key}`;
}

function randomHeights(
  random: Random
): Float32Array {
  return new Float32Array(CHUNK_SAMPLE_COUNT).map(() => randomInteger(random, -400, 400) / 8);
}
