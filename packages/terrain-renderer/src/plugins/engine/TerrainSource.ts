// Import Third-party Dependencies
import { AssetType } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { ChunkCoord } from "../../terrain/grid/ChunkCoord.ts";
import type { TerrainReader } from "../../terrain/Terrain.ts";
import type { TerrainChanges } from "../../terrain/TerrainEvents.ts";
import type { TerrainView } from "../../view/TerrainView.ts";

export interface OpenTerrain {
  readonly terrain: TerrainReader;
  readonly changes: TerrainChanges;
  readonly decoding: boolean;

  follow(chunk: ChunkCoord): void;
  attach(view: TerrainView): () => void;
}

export interface TerrainSource {
  open(): OpenTerrain;
}

// CONSTANTS
export const TERRAIN_SOURCE = new AssetType<TerrainSource>("terrain");
