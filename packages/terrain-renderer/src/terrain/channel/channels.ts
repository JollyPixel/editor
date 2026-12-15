// Import Internal Dependencies
import { HEIGHT_CHANNEL } from "./heights.ts";
import { HOLE_CHANNEL } from "./holes.ts";
import { SPLAT_CHANNEL } from "./splat.ts";
import type {
  ChunkChannel,
  TerrainChannel
} from "./TerrainChannel.ts";

// CONSTANTS
export const TERRAIN_CHANNELS: {
  readonly [TName in ChunkChannel]: TerrainChannel<TName>;
} = {
  heights: HEIGHT_CHANNEL,
  splat: SPLAT_CHANNEL,
  holes: HOLE_CHANNEL
};
export const CHUNK_CHANNELS = ["heights", "splat", "holes"] as const satisfies ChunkChannel[];
