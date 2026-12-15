// Import Internal Dependencies
import type { ChannelPatch } from "../terrain/channel/TerrainChannel.ts";
import type { TerrainReader } from "../terrain/Terrain.ts";
import type { GroundRect } from "./GroundRect.ts";

export interface TerrainStamp<TPatch extends ChannelPatch = ChannelPatch> {
  patches(
    terrain: TerrainReader
  ): TPatch[];
}

export interface BrushFootprint {
  readonly area: GroundRect;

  weightAt(
    x: number,
    z: number
  ): number;
}
