// Import Third-party Dependencies
import type { Vector3Like } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  type ChunkCoord
} from "../../terrain/grid/ChunkCoord.ts";
import type { TerrainReader } from "../../terrain/Terrain.ts";
import {
  LodRanges,
  REGION_SIZE
} from "./LodRanges.ts";
import {
  LodFocus,
  type LodFocusArea,
  type NodeFocus
} from "./LodFocus.ts";
import {
  SelectionWalk,
  type CachedBounds,
  type NodeRect,
  type WalkedNode
} from "./SelectionWalk.ts";
import {
  nodeKey,
  type NodeKey
} from "./nodeKey.ts";
import {
  nodeSeams,
  type NodeSeams
} from "./nodeSeams.ts";

export interface NodeBounds {
  readonly min: Readonly<Vector3Like>;
  readonly max: Readonly<Vector3Like>;
}

export interface SelectedNode {
  readonly level: number;
  /**
   * World X and Z of the node's corner, in metres.
   */
  readonly x: number;
  readonly z: number;
  /**
   * Side in metres: the level's node size, or half of it when the node draws
   * one quarter of a coarser node.
   */
  readonly size: number;
  readonly bounds: NodeBounds;
  /**
   * Factor on the level's distance bands, from the points of interest under
   * the node; 1 elsewhere.
   */
  readonly bias: number;
  /**
   * Distance in metres from the eye at which the node gives way to its
   * parent, and by which its vertices have reached the parent's surface;
   * Infinity when the node never gives way.
   */
  readonly morphEnd: number;
  /**
   * The level of detail both sides draw each edge and corner at, in
   * `NODE_EDGES` and `NODE_CORNERS` order, null where the node's neighbours
   * share its level; and the morph end both sides use there.
   */
  readonly seams: NodeSeams;
}

export interface QuadtreeSelectOptions {
  visible?: (bounds: NodeBounds) => boolean;
}

export class QuadtreeSelection {
  ranges: LodRanges;

  #terrain: TerrainReader;
  #bounds = new Map<NodeKey, CachedBounds>();
  #regions: { x: number; z: number; }[] | null = null;
  #focus = new LodFocus();
  #focusByNode = new Map<NodeKey, NodeFocus>();

  constructor(
    terrain: TerrainReader,
    ranges: LodRanges = new LodRanges()
  ) {
    this.#terrain = terrain;
    this.ranges = ranges;
  }

  focusOn(
    areas: Iterable<LodFocusArea>
  ): void {
    this.#focus = new LodFocus(areas);
    this.#focusByNode.clear();
  }

  invalidate(
    chunks?: Iterable<ChunkCoord>
  ): void {
    this.#regions = null;
    if (chunks === undefined) {
      this.#bounds.clear();

      return;
    }

    const reach: NodeRect[] = [];
    for (const { originSample: { x, z } } of chunks) {
      reach.push({ x: x - CHUNK_SAMPLES, z: z - CHUNK_SAMPLES, size: CHUNK_SAMPLES * 3 });
    }
    for (const [key, { rect }] of this.#bounds) {
      if (reach.some((other) => overlaps(rect, other))) {
        this.#bounds.delete(key);
      }
    }
  }

  select(
    camera: Readonly<Vector3Like>,
    options: QuadtreeSelectOptions = {}
  ): SelectedNode[] {
    const { visible = () => true } = options;
    const selected: WalkedNode[] = [];
    const walk = new SelectionWalk(this.#terrain, this.ranges, {
      camera,
      visible,
      selected,
      bounds: this.#bounds,
      focus: (x, z, size) => {
        const key = nodeKey(x, z, size);
        let focus = this.#focusByNode.get(key);
        if (focus === undefined) {
          focus = this.#focus.over(x, z, size);
          this.#focusByNode.set(key, focus);
        }

        return focus;
      }
    });
    this.#regions ??= this.#knownRegions();
    for (const region of this.#regions) {
      walk.node(
        region.x * REGION_SIZE,
        region.z * REGION_SIZE,
        this.ranges.rootLevel
      );
    }
    const seams = nodeSeams(selected);

    return selected.map((node, index) => {
      return { ...node, seams: seams[index] };
    });
  }

  #knownRegions(): { x: number; z: number; }[] {
    const regions = new Map<string, { x: number; z: number; }>();
    const chunksPerRegion = REGION_SIZE / CHUNK_SAMPLES;
    for (const coord of this.#terrain.overview.coords()) {
      const x = Math.floor(coord.x / chunksPerRegion);
      const z = Math.floor(coord.z / chunksPerRegion);
      regions.set(`${x},${z}`, { x, z });
    }

    return [...regions.values()];
  }
}

function overlaps(
  left: NodeRect,
  right: NodeRect
): boolean {
  return left.x < right.x + right.size && right.x < left.x + left.size &&
    left.z < right.z + right.size && right.z < left.z + left.size;
}
