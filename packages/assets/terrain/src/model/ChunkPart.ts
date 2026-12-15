// Import Third-party Dependencies
import {
  CHUNK_CHANNELS,
  ChunkContents,
  ChunkCoord,
  TERRAIN_CHANNELS,
  type ChunkChannel,
  type ChunkEntry,
  type ChunkParts,
  type TerrainReader
} from "@jolly-pixel/terrain.renderer";

// CONSTANTS
const kIdPattern = /^(-?\d+)_(-?\d+)(?:_(splat|holes))?$/;

export class ChunkPart {
  readonly coord: ChunkCoord;
  readonly channel: ChunkChannel;

  static parse(
    id: string
  ): ChunkPart | null {
    const match = kIdPattern.exec(id);

    return match === null ?
      null :
      new ChunkPart(
        new ChunkCoord(Number(match[1]), Number(match[2])),
        CHUNK_CHANNELS.find((channel) => channel === match[3]) ?? "heights"
      );
  }

  static all(
    coord: ChunkCoord
  ): ChunkPart[] {
    return CHUNK_CHANNELS.map((channel) => new ChunkPart(coord, channel));
  }

  static listed(
    { x, z, hasHoles }: Pick<ChunkEntry, "x" | "z" | "hasHoles">
  ): ChunkPart[] {
    return ChunkPart.all(new ChunkCoord(x, z))
      .filter(({ channel }) => channel !== "holes" || hasHoles === true);
  }

  static assemble(
    coord: ChunkCoord,
    contents: ReadonlyMap<string, Uint8Array>
  ): ChunkContents | null {
    const { heights, splat, holes } = Object.fromEntries(
      ChunkPart.all(coord).map(({ channel, id }) => [channel, contents.get(id)])
    );

    return heights === undefined || splat === undefined ?
      null :
      ChunkContents.decode(coord, { heights, splat, holes });
  }

  constructor(
    coord: ChunkCoord,
    channel: ChunkChannel
  ) {
    this.coord = coord;
    this.channel = channel;
  }

  get id(): string {
    const { x, z } = this.coord;

    return this.channel === "heights" ? `${x}_${z}` : `${x}_${z}_${this.channel}`;
  }

  encode(
    terrain: TerrainReader
  ): Uint8Array | null {
    const chunk = terrain.chunk(this.coord);

    return chunk === undefined ? null : TERRAIN_CHANNELS[this.channel].encodeChunk(chunk);
  }

  decode(
    bytes: Uint8Array
  ): ChunkParts | null {
    return TERRAIN_CHANNELS[this.channel].decodeChunk(bytes);
  }
}
