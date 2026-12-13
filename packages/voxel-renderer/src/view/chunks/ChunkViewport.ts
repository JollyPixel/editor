// Import Third-party Dependencies
import type * as THREE from "three";

// Import Internal Dependencies
import type { ViewDistance } from "../options/ViewDistance.ts";
import type { ViewDistancePolicy } from "../options/VoxelRange.ts";
import {
  CoarseLevels,
  type CoarseSelectedFn
} from "./CoarseLevels.ts";

export interface ChunkViewportOptions {
  focus: THREE.Vector3Like | null;
  viewDistance: ViewDistance;
  policy: ViewDistancePolicy;
  chunkSize: number;
  farDistance?: number;
  coarse?: CoarseLevels;
}

export class ChunkViewport {
  readonly focus: THREE.Vector3Like | null;
  readonly viewDistance: ViewDistance;
  readonly policy: ViewDistancePolicy;
  readonly chunkSize: number;
  readonly farDistance: number;
  readonly coarse: CoarseLevels;

  #offset = {
    x: 0,
    y: 0,
    z: 0
  };

  constructor(
    options: ChunkViewportOptions
  ) {
    const {
      focus,
      viewDistance,
      policy,
      chunkSize,
      farDistance = Infinity,
      coarse = CoarseLevels.None
    } = options;

    this.focus = focus === null ? null : {
      x: focus.x,
      y: focus.y,
      z: focus.z
    };
    this.viewDistance = viewDistance;
    this.policy = policy;
    this.chunkSize = chunkSize;
    this.farDistance = farDistance;
    this.coarse = focus === null ? CoarseLevels.None : coarse;
  }

  get unbounded(): boolean {
    return this.focus === null || this.viewDistance.unlimited;
  }

  get detailed(): boolean {
    return this.focus !== null && Number.isFinite(this.farDistance);
  }

  contains(
    origin: THREE.Vector3Like,
    retain: boolean,
    span = this.chunkSize
  ): boolean {
    const { focus, chunkSize } = this;
    if (focus === null || this.viewDistance.unlimited) {
      return true;
    }

    const { x, y, z } = this.#centerOffset(focus, origin, span);

    return retain ?
      this.viewDistance.retains(x, y, z, chunkSize) :
      this.viewDistance.admits(x, y, z, chunkSize);
  }

  isFar(
    origin: THREE.Vector3Like,
    currentlyFar = false,
    span = this.chunkSize
  ): boolean {
    if (!this.detailed) {
      return false;
    }

    const distance = Math.sqrt(this.distanceSquaredTo(origin, span));
    const hysteresis = currentlyFar ? this.chunkSize / 2 : 0;

    return distance > this.farDistance - hysteresis;
  }

  distanceSquaredTo(
    origin: THREE.Vector3Like,
    span = this.chunkSize
  ): number {
    const { focus } = this;
    if (focus === null) {
      return 0;
    }

    const { x, y, z } = this.#centerOffset(focus, origin, span);

    return (x * x) + (y * y) + (z * z);
  }

  coarseLevelAt(
    cx: number,
    cz: number,
    selected?: CoarseSelectedFn
  ): number {
    return this.focus === null ?
      0 :
      this.coarse.levelAt(cx, cz, this.focus, this.chunkSize, selected);
  }

  focusMovedFrom(
    last: THREE.Vector3Like | null
  ): boolean {
    if (
      last === null ||
      this.focus === null
    ) {
      return true;
    }

    const { focus } = this;
    const threshold = this.chunkSize / 2;

    return Math.abs(focus.x - last.x) >= threshold ||
      Math.abs(focus.y - last.y) >= threshold ||
      Math.abs(focus.z - last.z) >= threshold;
  }

  differsFrom(
    other: ChunkViewport | null
  ): boolean {
    return other === null ||
      other.viewDistance !== this.viewDistance ||
      other.policy !== this.policy ||
      other.farDistance !== this.farDistance ||
      !other.coarse.equals(this.coarse) ||
      this.focusMovedFrom(other.focus);
  }

  #centerOffset(
    focus: THREE.Vector3Like,
    origin: THREE.Vector3Like,
    span: number
  ): THREE.Vector3Like {
    const half = span / 2;
    const offset = this.#offset;

    offset.x = origin.x + half - focus.x;
    offset.y = origin.y + half - focus.y;
    offset.z = origin.z + half - focus.z;

    return offset;
  }
}
