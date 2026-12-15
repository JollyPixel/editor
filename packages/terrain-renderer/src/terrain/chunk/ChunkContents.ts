// Import Internal Dependencies
import {
  encodeHeightBytes,
  HEIGHT_CHANNEL
} from "../channel/heights.ts";
import { SPLAT_CHANNEL } from "../channel/splat.ts";
import type { ChunkCoord } from "../grid/ChunkCoord.ts";
import {
  ChunkGrid,
  type ChunkTier
} from "../grid/ChunkGrid.ts";
import { HEIGHT_RANGE } from "./HeightRange.ts";
import { SPLAT_TEXEL_COUNT } from "./SplatMap.ts";
import { SplatTexels } from "./SplatTexels.ts";

export interface ChunkParts {
  readonly heights?: Float32Array;
  readonly splat?: SplatTexels;
  readonly holes?: Uint8Array;
}

export interface ChunkBytes {
  readonly heights?: Uint8Array;
  readonly splat?: Uint8Array;
  readonly holes?: Uint8Array;
  /**
   * Tier of the flat ground that stands in for missing heights.
   * @default 1
   */
  readonly tier?: ChunkTier;
}

export interface EncodedChunk {
  x: number;
  z: number;
  heights: Uint8Array;
  splat: Uint8Array;
  holes?: Uint8Array;
}

export class ChunkContents implements ChunkParts {
  readonly coord: ChunkCoord;
  readonly grid: ChunkGrid;
  readonly heights: Float32Array;
  readonly splat: SplatTexels;
  readonly holes: Uint8Array | undefined;

  static decode(
    coord: ChunkCoord,
    { heights, splat, holes, tier = 1 }: ChunkBytes
  ): ChunkContents | null {
    const ground = heights === undefined ?
      { heights: new Float32Array(ChunkGrid.at(tier).sampleCount) } :
      HEIGHT_CHANNEL.decodeChunk(heights);
    const painted = splat === undefined ? {} : SPLAT_CHANNEL.decodeChunk(splat);
    if (ground === null || painted === null) {
      return null;
    }

    const grid = ChunkGrid.fromSampleCount(ground.heights.length);

    return holes !== undefined && holes.length !== grid?.holeBytes ?
      null :
      new ChunkContents(coord, { ...ground, ...painted, holes });
  }

  constructor(
    coord: ChunkCoord,
    {
      heights = new Float32Array(ChunkGrid.at(1).sampleCount),
      splat = SplatTexels.uniform(SPLAT_TEXEL_COUNT),
      holes
    }: ChunkParts = {}
  ) {
    const grid = ChunkGrid.fromSampleCount(heights.length);
    if (grid === null || !HEIGHT_RANGE.holds(heights)) {
      throw new RangeError(
        `Chunk ${coord.key} needs ${ChunkGrid.all().map(({ sampleCount }) => sampleCount).join(", ")} ` +
        `finite heights within ${HEIGHT_RANGE}.`
      );
    }
    if (splat.count !== SPLAT_TEXEL_COUNT) {
      throw new RangeError(`Chunk ${coord.key} needs ${SPLAT_TEXEL_COUNT} splat texels, got ${splat.count}.`);
    }
    if (holes !== undefined && holes.length !== grid.holeBytes) {
      throw new RangeError(
        `Chunk ${coord.key} at x${grid.tier} needs ${grid.holeBytes} hole bytes, got ${holes.length}.`
      );
    }

    this.coord = coord;
    this.grid = grid;
    this.heights = heights;
    this.splat = splat;
    this.holes = holes;
  }

  encode(): EncodedChunk {
    const { coord, heights, splat, holes } = this;

    return {
      x: coord.x,
      z: coord.z,
      heights: encodeHeightBytes(heights),
      splat: splat.encode(),
      ...(holes === undefined ? {} : { holes: holes.slice() })
    };
  }
}
