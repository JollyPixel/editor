// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/math";

// Import Internal Dependencies
import type {
  GroundSample,
  Relief
} from "./Relief.ts";

// CONSTANTS
const kMaxTerraceFlat = 0.98;

export class TerraceRelief implements Relief {
  #step: number;
  #flat: number;

  constructor(
    step: number,
    sharpness: number
  ) {
    this.#step = step;
    this.#flat = clamp(sharpness, 0, kMaxTerraceFlat);
  }

  delta(
    { height }: Pick<GroundSample, "height">
  ): number {
    const base = Math.floor(height / this.#step) * this.#step;
    const within = (height - base) / this.#step;
    const rise = clamp((within - this.#flat / 2) / (1 - this.#flat), 0, 1);

    return base + this.#step * rise * rise * (3 - 2 * rise) - height;
  }
}
