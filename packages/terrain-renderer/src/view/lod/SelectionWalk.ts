// Import Third-party Dependencies
import type { Vector3Like } from "@jolly-pixel/math";

// Import Internal Dependencies
import { HeightRange } from "../../terrain/chunk/HeightRange.ts";
import { ChunkCoord } from "../../terrain/grid/ChunkCoord.ts";
import { chunkHeightRange } from "../../terrain/surface/chunkHeightRange.ts";
import type { TerrainReader } from "../../terrain/Terrain.ts";
import type { LodRanges } from "./LodRanges.ts";
import type { NodeFocus } from "./LodFocus.ts";
import {
  nodeKey,
  type NodeKey
} from "./nodeKey.ts";
import type {
  NodeBounds,
  SelectedNode
} from "./QuadtreeSelection.ts";

// CONSTANTS
const kMaxSplitRatio = 0.75;
const kRootReach = Object.freeze({
  uncovered: true,
  ceiling: Infinity
});

export type WalkedNode = Omit<SelectedNode, "seams">;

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
  readonly bounds: Map<NodeKey, CachedBounds>;
  readonly focus: (x: number, z: number, size: number) => NodeFocus;
}
export type WalkResult = "handled" | "outOfRange";

type PlacedNode = Pick<WalkedNode, "level" | "x" | "z" | "size" | "bounds">;

interface ParentReach {
  readonly uncovered: boolean;
  readonly ceiling: number;
}

interface NodeBand {
  readonly near: number;
  readonly far: number;
  readonly bias: number;
  readonly minLevel: number;
}

export class SelectionWalk {
  #terrain: TerrainReader;
  #ranges: LodRanges;
  #camera: Readonly<Vector3Like>;
  #visible: (bounds: NodeBounds) => boolean;
  #selected: WalkedNode[];
  #bounds: Map<NodeKey, CachedBounds>;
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
    parent: ParentReach = kRootReach
  ): WalkResult {
    const { uncovered, ceiling } = parent;
    const size = this.#ranges.nodeSize(level);
    const bounds = this.#nodeBounds(x, z, size);
    if (bounds === null) {
      return "handled";
    }

    const band = this.#band(x, z, level, ceiling);
    const { minLevel } = band;
    const inRange = this.#within(bounds, band.far);
    if (!inRange && (!Number.isFinite(minLevel) || (level <= minLevel && !uncovered))) {
      return "outOfRange";
    }
    if (!this.#visible(bounds)) {
      return "handled";
    }

    const refine = level > minLevel || (
      inRange &&
      level > this.#finestLevel(x, z, level) &&
      this.#within(bounds, band.near)
    );
    if (!refine) {
      this.#select({ level, x, z, size, bounds }, band, inRange);

      return "handled";
    }

    const half = size / 2;
    for (const [childX, childZ] of [
      [x, z],
      [x + half, z],
      [x, z + half],
      [x + half, z + half]
    ]) {
      const result = this.node(childX, childZ, level - 1, {
        uncovered: !inRange || level > minLevel,
        ceiling: band.near
      });
      if (result === "handled" || !inRange) {
        continue;
      }

      const quarter = this.#nodeBounds(childX, childZ, half);
      if (quarter !== null && this.#visible(quarter)) {
        this.#select(
          { level, x: childX, z: childZ, size: half, bounds: quarter },
          this.#band(childX, childZ, level, ceiling),
          true
        );
      }
    }

    return "handled";
  }

  #band(
    x: number,
    z: number,
    level: number,
    ceiling: number
  ): NodeBand {
    const { bias, minLevel } = this.#focus(x, z, this.#ranges.nodeSize(level));
    const far = Math.min(ceiling, this.#ranges.range(level) * bias);

    return {
      near: Math.min(this.#ranges.range(level - 1) * bias, far * kMaxSplitRatio),
      far,
      bias,
      minLevel
    };
  }

  #select(
    placed: PlacedNode,
    band: NodeBand,
    inRange: boolean
  ): void {
    const yields = inRange && placed.level < band.minLevel && placed.level < this.#ranges.rootLevel;
    this.#selected.push({
      ...placed,
      bias: band.bias,
      morphEnd: yields ? band.far : Infinity
    });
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

    return -Math.log2(tier);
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
    const key = nodeKey(x, z, size);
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
    const range = HeightRange.union(ranges);
    if (range === null) {
      return null;
    }

    const reach = ChunkCoord.containing(x + size, z + size);
    let low = range.min;
    let peak = range.max;
    for (let chunkZ = first.z - 1; chunkZ <= last.z + 1; chunkZ++) {
      for (let chunkX = first.x - 1; chunkX <= last.x + 1; chunkX++) {
        const around = chunkHeightRange(this.#terrain, new ChunkCoord(chunkX, chunkZ));
        if (around === null) {
          continue;
        }
        peak = Math.max(peak, around.max);
        if (chunkX >= first.x && chunkX <= reach.x && chunkZ >= first.z && chunkZ <= reach.z) {
          low = Math.min(low, around.min);
        }
      }
    }

    return {
      min: { x, y: low, z },
      max: { x: x + size, y: peak, z: z + size }
    };
  }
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
