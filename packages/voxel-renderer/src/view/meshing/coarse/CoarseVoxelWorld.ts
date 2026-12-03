// Import Internal Dependencies
import type { VoxelCoord } from "../../../document/world/types.ts";
import {
  AUTHORED_LAYER_VISIBILITY,
  type MeshableLayer,
  type MeshableLayerChunk,
  type MeshableLayerVisibility,
  type MeshableWorld
} from "../types.ts";
import { CoarseVoxelChunk } from "./CoarseVoxelChunk.ts";

// CONSTANTS
const kOrigin: Readonly<VoxelCoord> = Object.freeze({
  x: 0,
  y: 0,
  z: 0
});

export class CoarseVoxelLayer implements MeshableLayer {
  readonly source: MeshableLayer;
  readonly position = kOrigin;

  #world: CoarseVoxelWorld;
  #chunks = new Map<string, CoarseVoxelChunk | undefined>();

  constructor(
    source: MeshableLayer,
    world: CoarseVoxelWorld
  ) {
    this.source = source;
    this.#world = world;
  }

  get name(): string | undefined {
    return this.source.name;
  }

  get visible(): boolean {
    return this.source.visible;
  }

  get compositing(): "replace" | "composite" {
    return this.source.compositing;
  }

  chunkAt(
    cx: number,
    cy: number,
    cz: number
  ): CoarseVoxelChunk | undefined {
    const key = `${cx},${cy},${cz}`;
    if (this.#chunks.has(key)) {
      return this.#chunks.get(key);
    }

    const chunk = new CoarseVoxelChunk({
      source: this.source,
      chunkSize: this.#world.chunkSize,
      level: this.#world.level,
      cx,
      cy,
      cz
    });
    const sourced = chunk.sourced ? chunk : undefined;
    this.#chunks.set(key, sourced);

    return sourced;
  }

  reset(): void {
    this.#chunks.clear();
  }
}

export class CoarseVoxelWorld implements MeshableWorld {
  readonly level: number;

  #source: MeshableWorld;
  #layers: CoarseVoxelLayer[] = [];

  constructor(
    source: MeshableWorld,
    level: number
  ) {
    if (!Number.isInteger(level) || level < 1) {
      throw new RangeError(
        `CoarseVoxelWorld: level must be a positive integer, got '${level}'.`
      );
    }

    this.#source = source;
    this.level = level;
  }

  get chunkSize(): number {
    return this.#source.chunkSize;
  }

  get scale(): number {
    return 2 ** this.level;
  }

  layers(): readonly CoarseVoxelLayer[] {
    const sources = this.#source.layers();
    const known = this.#layers;
    if (
      known.length !== sources.length ||
      known.some((layer, index) => layer.source !== sources[index])
    ) {
      this.#layers = sources.map((source) => new CoarseVoxelLayer(source, this));
    }

    return this.#layers;
  }

  reset(): void {
    for (const layer of this.#layers) {
      layer.reset();
    }
  }

  membersAt(
    cx: number,
    cy: number,
    cz: number,
    visibility: MeshableLayerVisibility = AUTHORED_LAYER_VISIBILITY
  ): MeshableLayerChunk[] {
    const members: MeshableLayerChunk[] = [];
    for (const layer of this.layers()) {
      if (!visibility.isVisible(layer)) {
        continue;
      }

      const chunk = layer.chunkAt(cx, cy, cz);
      if (chunk !== undefined) {
        members.push({
          layer,
          chunk
        });
      }
    }

    return members;
  }
}
