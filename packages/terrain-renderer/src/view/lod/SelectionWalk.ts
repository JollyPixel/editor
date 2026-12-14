// Import Third-party Dependencies
import type { Vector3Like } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  mergeRanges,
  type HeightRange
} from "../../terrain/chunk/HeightRange.ts";
import { ChunkCoord } from "../../terrain/grid/ChunkCoord.ts";
import type { TerrainReader } from "../../terrain/Terrain.ts";
import {
  finestLevel,
  type LodRanges
} from "./LodRanges.ts";
import type { NodeFocus } from "./LodFocus.ts";
import type {
  NodeBounds,
  SelectedNode
} from "./QuadtreeSelection.ts";

// CONSTANTS
const kInterpolatedFrom = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1]
] as const;

export type WalkedNode = Omit<SelectedNode, "skirts">;

export interface NodeRect {
  readonly x: number;
  readonly z: number;
  readonly size: number;
}

export interface CachedBounds {
  readonly rect: NodeRect;
  readonly bounds: NodeBounds | null;
}

export interface WalkFrame {
  readonly camera: Readonly<Vector3Like>;
  readonly visible: (bounds: NodeBounds) => boolean;
  readonly selected: WalkedNode[];
  readonly bounds: Map<string, CachedBounds>;
  readonly focus: (x: number, z: number, size: number) => NodeFocus;
}
export type WalkResult = "handled" | "outOfRange";

export class SelectionWalk {
  #terrain: TerrainReader;
  #ranges: LodRanges;
  #camera: Readonly<Vector3Like>;
  #visible: (bounds: NodeBounds) => boolean;
  #selected: WalkedNode[];
  #bounds: Map<string, CachedBounds>;
  #focus: WalkFrame["focus"];

  constructor(
    terrain: TerrainReader,
    ranges: LodRanges,
    frame: WalkFrame
  ) {
    this.#terrain = terrain;
    this.#ranges = ranges;
    this.#camera = frame.camera;
    this.#visible = frame.visible;
    this.#selected = frame.selected;
    this.#bounds = frame.bounds;
    this.#focus = frame.focus;
  }

  node(
    x: number,
    z: number,
    level: number,
    uncovered = true
  ): WalkResult {
    const size = this.#ranges.nodeSize(level);
    const bounds = this.#nodeBounds(x, z, size);
    if (bounds === null) {
      return "handled";
    }

    const { bias, minLevel } = this.#focus(x, z, size);
    const inRange = this.#within(bounds, this.#ranges.range(level) * bias);
    if (!inRange && (!Number.isFinite(minLevel) || (level <= minLevel && !uncovered))) {
      return "outOfRange";
    }
    if (!this.#visible(bounds)) {
      return "handled";
    }

    const refine = level > minLevel || (
      inRange &&
      level > this.#finestLevel(x, z, level) &&
      this.#within(bounds, this.#ranges.range(level - 1) * bias)
    );
    if (!refine) {
      this.#selected.push({ level, x, z, size, bounds, bias });

      return "handled";
    }

    const half = size / 2;
    for (const [childX, childZ] of [
      [x, z],
      [x + half, z],
      [x, z + half],
      [x + half, z + half]
    ]) {
      if (this.node(childX, childZ, level - 1, !inRange || level > minLevel) === "handled" || !inRange) {
        continue;
      }

      const quarter = this.#nodeBounds(childX, childZ, half);
      if (quarter !== null && this.#visible(quarter)) {
        this.#selected.push({
          level,
          x: childX,
          z: childZ,
          size: half,
          bounds: quarter,
          bias: this.#focus(childX, childZ, half).bias
        });
      }
    }

    return "handled";
  }

  #finestLevel(
    x: number,
    z: number,
    level: number
  ): number {
    if (level > 0) {
      return 0;
    }

    const tier = this.#terrain.chunk(ChunkCoord.containing(x, z))?.tier ?? 1;

    return finestLevel(tier);
  }

  #within(
    bounds: NodeBounds,
    range: number
  ): boolean {
    const dx = axisGap(this.#camera.x, bounds.min.x, bounds.max.x);
    const dy = axisGap(this.#camera.y, bounds.min.y, bounds.max.y);
    const dz = axisGap(this.#camera.z, bounds.min.z, bounds.max.z);

    return dx * dx + dy * dy + dz * dz <= range * range;
  }

  #nodeBounds(
    x: number,
    z: number,
    size: number
  ): NodeBounds | null {
    const key = `${x},${z},${size}`;
    let cached = this.#bounds.get(key);
    if (cached === undefined) {
      cached = {
        rect: { x, z, size },
        bounds: this.#computeBounds(x, z, size)
      };
      this.#bounds.set(key, cached);
    }

    return cached.bounds;
  }

  #computeBounds(
    x: number,
    z: number,
    size: number
  ): NodeBounds | null {
    const first = ChunkCoord.containing(x, z);
    const last = ChunkCoord.containing(x + size - 1, z + size - 1);
    const ranges: (HeightRange | null)[] = [];
    for (let chunkZ = first.z; chunkZ <= last.z; chunkZ++) {
      for (let chunkX = first.x; chunkX <= last.x; chunkX++) {
        ranges.push(chunkHeightRange(this.#terrain, new ChunkCoord(chunkX, chunkZ)));
      }
    }
    const range = mergeRanges(ranges);
    if (range === null) {
      return null;
    }

    return {
      min: { x, y: range.min, z },
      max: { x: x + size, y: range.max, z: z + size }
    };
  }
}

function chunkHeightRange(
  terrain: TerrainReader,
  coord: ChunkCoord
): HeightRange | null {
  const chunk = terrain.chunk(coord);
  if (chunk !== undefined) {
    return chunk.heightRange;
  }
  if (!terrain.knows(coord)) {
    return null;
  }

  return mergeRanges(kInterpolatedFrom.map(
    ([dx, dz]) => terrain.overview.heightRange(new ChunkCoord(coord.x + dx, coord.z + dz))
  ));
}

function axisGap(
  value: number,
  min: number,
  max: number
): number {
  if (value < min) {
    return min - value;
  }

  return value > max ? value - max : 0;
}
