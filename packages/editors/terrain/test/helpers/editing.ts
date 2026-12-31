// Import Third-party Dependencies
import {
  TerrainDocument,
  TerrainPreview
} from "@jolly-pixel/asset.terrain/client";
import {
  CHUNK_SAMPLES,
  TILE_SAMPLE_COUNT,
  TileCoord,
  type SamplePoint
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  createTerrainHistory,
  TERRAIN_HISTORY_SCOPE
} from "#src/shared/terrainHistory.ts";

export type ChunkPosition = readonly [x: number, z: number];

export function editingSetup(
  chunks: readonly ChunkPosition[] = [[0, 0]],
  prepare?: (document: TerrainDocument) => void
) {
  const document = new TerrainDocument();
  for (const [x, z] of chunks) {
    document.addChunk(x, z);
  }
  prepare?.(document);
  const history = createTerrainHistory(document);

  return {
    document,
    history,
    preview: new TerrainPreview(document),
    undo: () => history.undo(TERRAIN_HISTORY_SCOPE),
    undoCount: () => history.state(TERRAIN_HISTORY_SCOPE).undoCount
  };
}

export function flatTile(
  { x, z }: SamplePoint,
  height: number
) {
  return {
    tile: TileCoord.containing(x, z),
    heights: new Float32Array(TILE_SAMPLE_COUNT).fill(height)
  };
}

export function chunkCentre(
  x: number,
  z: number
) {
  return {
    x: (x + 0.5) * CHUNK_SAMPLES,
    z: (z + 0.5) * CHUNK_SAMPLES
  };
}

export function texture(
  id: string
) {
  return { id, kind: "texture" };
}
