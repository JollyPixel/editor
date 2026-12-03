// Import Third-party Dependencies
import type * as THREE from "three";

// Import Internal Dependencies
import type { VoxelCoord } from "../../document/world/types.ts";

// CONSTANTS
const kHysteresisChunks = 0.5;

export interface CoarseNode {
  readonly key: string;
  readonly level: number;
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly scale: number;
  readonly span: number;
  readonly origin: Readonly<VoxelCoord>;
}

export type CoarseSelectedFn = (
  level: number,
  nx: number,
  nz: number
) => boolean;

export function coarseNodeAt(
  level: number,
  cx: number,
  cy: number,
  cz: number,
  chunkSize: number
): CoarseNode {
  const scale = 2 ** level;
  const span = chunkSize * scale;

  return {
    key: coarseNodeKey(level, cx, cy, cz),
    level,
    cx,
    cy,
    cz,
    scale,
    span,
    origin: {
      x: cx * span,
      y: cy * span,
      z: cz * span
    }
  };
}

export function coarseNodeKey(
  level: number,
  cx: number,
  cy: number,
  cz: number
): string {
  return `coarse:${level}:${cx},${cy},${cz}`;
}

export function coarseColumnKey(
  level: number,
  nx: number,
  nz: number
): string {
  return `${level}:${nx},${nz}`;
}

export class CoarseLevels {
  static readonly None = new CoarseLevels([]);

  static from(
    distances: readonly number[]
  ): CoarseLevels {
    return distances.length === 0 ?
      CoarseLevels.None :
      new CoarseLevels(distances);
  }

  readonly distances: readonly number[];

  constructor(
    distances: readonly number[]
  ) {
    distances.forEach((distance, index) => {
      if (!Number.isFinite(distance) || distance <= 0) {
        throw new RangeError(
          `CoarseLevels: distances must be positive finite chunk counts, got '${distance}'.`
        );
      }
      if (index > 0 && distance <= distances[index - 1]) {
        throw new RangeError(
          "CoarseLevels: distances must increase from one level to the next."
        );
      }
    });

    this.distances = Object.freeze([...distances]);
  }

  get maxLevel(): number {
    return this.distances.length;
  }

  equals(
    other: CoarseLevels
  ): boolean {
    return other.distances.length === this.distances.length &&
      other.distances.every((distance, index) => distance === this.distances[index]);
  }

  levelAt(
    cx: number,
    cz: number,
    focus: THREE.Vector3Like,
    chunkSize: number,
    selected: CoarseSelectedFn = () => false
  ): number {
    for (let level = this.maxLevel; level >= 1; level--) {
      const span = chunkSize * (2 ** level);
      const nx = cx >> level;
      const nz = cz >> level;
      const dx = ((nx + 0.5) * span) - focus.x;
      const dz = ((nz + 0.5) * span) - focus.z;
      const distance = Math.sqrt((dx * dx) + (dz * dz)) / chunkSize;
      const hysteresis = selected(level, nx, nz) ? kHysteresisChunks : 0;
      if (distance >= this.distances[level - 1] - hysteresis) {
        return level;
      }
    }

    return 0;
  }
}
