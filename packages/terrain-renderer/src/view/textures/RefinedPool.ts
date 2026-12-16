// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  createTierArrays,
  type RefinedTier,
  type TierArrays
} from "./TierArrays.ts";

// CONSTANTS
const kFirstRefinedCapacity = 4;

export class RefinedPool {
  arrays: TierArrays;

  #tier: RefinedTier;
  #maxCapacity: number;
  #capacity = 0;
  #next = 0;
  #free: number[] = [];

  constructor(
    tier: RefinedTier,
    maxCapacity: number
  ) {
    this.#tier = tier;
    this.#maxCapacity = maxCapacity;
    this.arrays = createTierArrays(tier, 1);
  }

  claim(): { layer: number; grown: boolean; } {
    const reused = this.#free.pop();
    if (reused !== undefined) {
      return { layer: reused, grown: false };
    }

    const layer = this.#next++;
    const grown = layer >= this.#capacity;
    if (grown) {
      this.#grow(clamp(this.#capacity * 2, kFirstRefinedCapacity, this.#maxCapacity));
    }

    return { layer, grown };
  }

  release(
    layer: number
  ): void {
    this.#free.push(layer);
  }

  dispose(): void {
    this.arrays.heights.dispose();
    this.arrays.holes.dispose();
  }

  #grow(
    capacity: number
  ): void {
    const arrays = createTierArrays(this.#tier, capacity);
    const { heights, holes } = arrays;
    if (this.#capacity > 0) {
      arrays.heightData.set(this.arrays.heightData);
      arrays.holeData.set(this.arrays.holeData);
      for (let layer = 0; layer < this.#capacity; layer++) {
        heights.addLayerUpdate(layer);
        holes.addLayerUpdate(layer);
      }
      heights.needsUpdate = true;
      holes.needsUpdate = true;
    }
    this.dispose();
    this.arrays = arrays;
    this.#capacity = capacity;
  }
}
