// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { TerrainPointsOfInterestReader } from "../model/TerrainPointsOfInterest.ts";
import { TERRAIN_CHANNELS } from "../terrain/channel/channels.ts";
import type { ChunkChannel } from "../terrain/channel/TerrainChannel.ts";
import type {
  ChunkContents,
  ChunkParts
} from "../terrain/chunk/ChunkContents.ts";
import type { TerrainChunk } from "../terrain/chunk/TerrainChunk.ts";
import {
  ChunkCoord,
  type ChunkKey
} from "../terrain/grid/ChunkCoord.ts";
import { ChunkGrid } from "../terrain/grid/ChunkGrid.ts";
import { TileCoord } from "../terrain/grid/TileCoord.ts";
import { MAX_LOADED_CHUNKS } from "../terrain/ChunkPlacement.ts";
import type { Terrain } from "../terrain/Terrain.ts";
import type { TerrainEvents } from "../terrain/TerrainEvents.ts";

// CONSTANTS
export const STREAM_RADIUS = 8;
const kUnloadRadius = STREAM_RADIUS + 1;
const kReadBatch = 64;

export interface ChunkSource {
  subscribe(coords: readonly ChunkCoord[]): void;
  unsubscribe(coords: readonly ChunkCoord[]): void;
  read(coords: readonly ChunkCoord[]): Promise<ChunkContents[]>;
}

export class TerrainStream extends Emitter<TerrainEvents> {
  #terrain: Terrain;
  #pointsOfInterest: TerrainPointsOfInterestReader;
  #source: ChunkSource | null = null;
  #centre: ChunkCoord | null = null;
  #subscribed = new Map<ChunkKey, ChunkCoord>();
  #pinned = new Map<ChunkKey, ChunkCoord>();
  #early = new Map<ChunkKey, ChunkParts>();

  constructor(
    terrain: Terrain,
    pointsOfInterest: TerrainPointsOfInterestReader
  ) {
    super();
    this.#terrain = terrain;
    this.#pointsOfInterest = pointsOfInterest;
  }

  connect(
    source: ChunkSource
  ): void {
    if (this.#source !== null) {
      throw new Error("The terrain stream already has a chunk source.");
    }

    this.#source = source;
  }

  subscribed(): IterableIterator<ChunkCoord> {
    return this.#subscribed.values();
  }

  isSubscribed(
    coord: ChunkCoord
  ): boolean {
    return this.#subscribed.has(coord.key);
  }

  wants(
    coord: ChunkCoord
  ): boolean {
    if (this.#source === null) {
      return true;
    }

    return this.#centre !== null &&
      (this.#centre.reaches(coord, STREAM_RADIUS) || this.#pinned.has(coord.key));
  }

  isPinned(
    coord: ChunkCoord
  ): boolean {
    return this.#pinned.has(coord.key);
  }

  follow(
    centre: ChunkCoord
  ): void {
    if (this.#centre?.equals(centre) === true) {
      return;
    }

    this.#centre = centre;
    this.refresh();
  }

  refresh(): void {
    const source = this.#source;
    const centre = this.#centre;
    if (source === null || centre === null) {
      return;
    }

    this.#pinned = this.#pickPinned(centre);
    const dropped: ChunkCoord[] = [];
    for (const coord of [...this.#subscribed.values()]) {
      const kept = centre.reaches(coord, kUnloadRadius) || this.#pinned.has(coord.key);
      if (!this.#terrain.knows(coord) || !kept) {
        this.#subscribed.delete(coord.key);
        this.#early.delete(coord.key);
        dropped.push(coord);
      }
    }
    if (dropped.length > 0) {
      source.unsubscribe(dropped);
    }

    const wanted = [...this.#terrain.overview.coords()]
      .filter((coord) => !this.#subscribed.has(coord.key) && centre.reaches(coord, STREAM_RADIUS))
      .sort((left, right) => centre.squaredDistanceTo(left) - centre.squaredDistanceTo(right))
      .concat([...this.#pinned.values()].filter((coord) => !this.#subscribed.has(coord.key) &&
        !centre.reaches(coord, STREAM_RADIUS)));
    for (const coord of wanted) {
      this.#subscribed.set(coord.key, coord);
    }
    if (wanted.length > 0) {
      source.subscribe(wanted);
    }

    for (const { coord } of [...this.#terrain.chunks()]) {
      if (!this.#subscribed.has(coord.key)) {
        this.#terrain.unloadChunk(coord);
        this.emit("chunkRemoved", coord);
      }
    }
  }

  async* read(
    coords: Iterable<ChunkCoord>
  ): AsyncIterableIterator<ChunkContents> {
    const unloaded: ChunkCoord[] = [];
    for (const coord of coords) {
      const chunk = this.#terrain.chunk(coord);
      if (chunk !== undefined) {
        yield chunk.contents();
      }
      else if (this.#terrain.knows(coord)) {
        unloaded.push(coord);
      }
    }

    for (let start = 0; start < unloaded.length; start += kReadBatch) {
      yield* await this.#source?.read(unloaded.slice(start, start + kReadBatch)) ?? [];
    }
  }

  received(
    coord: ChunkCoord,
    parts: ChunkParts
  ): void {
    const { key } = coord;
    if (!this.#subscribed.has(key) || !this.#terrain.knows(coord)) {
      return;
    }

    const { heights, splat, holes } = { ...this.#early.get(key), ...parts };
    if (heights !== undefined) {
      this.#early.delete(key);
      const fits = holes?.length === ChunkGrid.fromSampleCount(heights.length)?.holeBytes;
      this.#terrain.loadChunk(coord, { heights, splat, holes: fits ? holes : undefined });
      this.emit("chunkAdded", coord);

      return;
    }

    const chunk = this.#terrain.chunk(coord);
    if (chunk === undefined) {
      this.#early.set(key, { splat, holes });

      return;
    }
    if (parts.splat !== undefined) {
      this.#terrain.loadSplat(coord, parts.splat);
      this.#emitTiles("splat", chunk);
    }
    if (parts.holes?.length === ChunkGrid.at(chunk.tier).holeBytes) {
      this.#terrain.loadHoles(coord, parts.holes);
      this.#emitTiles("holes", chunk);
    }
  }

  #emitTiles(
    channel: ChunkChannel,
    { coord, tier }: TerrainChunk
  ): void {
    this.emit("tilesChanged", channel, TileCoord.all(coord, TERRAIN_CHANNELS[channel].tileTier(tier)));
  }

  #pickPinned(
    centre: ChunkCoord
  ): Map<ChunkKey, ChunkCoord> {
    const priorities = new Map<ChunkKey, { coord: ChunkCoord; priority: number; }>();
    for (const { chunks, priority } of this.#pointsOfInterest.pointsOfInterest()) {
      for (const { x, z } of chunks) {
        const coord = new ChunkCoord(x, z);
        const known = priorities.get(coord.key);
        if (this.#terrain.knows(coord) && !centre.reaches(coord, kUnloadRadius) &&
          (known === undefined || known.priority < priority)) {
          priorities.set(coord.key, { coord, priority });
        }
      }
    }

    const inCircle = [...this.#terrain.overview.coords()]
      .filter((coord) => centre.reaches(coord, kUnloadRadius)).length;
    const picked = [...priorities.values()]
      .sort((left, right) => right.priority - left.priority ||
        centre.squaredDistanceTo(left.coord) - centre.squaredDistanceTo(right.coord))
      .slice(0, Math.max(0, MAX_LOADED_CHUNKS - inCircle));

    return new Map(picked.map(({ coord }) => [coord.key, coord]));
  }
}
