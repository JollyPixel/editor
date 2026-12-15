// Import Internal Dependencies
import type { TerrainReader } from "../terrain/Terrain.ts";

export interface GroundSample {
  readonly terrain: TerrainReader;
  readonly x: number;
  readonly z: number;
  readonly spacing: number;
  readonly height: number;
}

export interface Relief {
  delta(
    sample: GroundSample
  ): number;
}
