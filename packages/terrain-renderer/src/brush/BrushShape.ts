// Import Internal Dependencies
import {
  Falloff,
  type FalloffCurve
} from "./Falloff.ts";

export interface BrushShapeOptions {
  /**
   * Radius of the brush, in metres.
   */
  radius: number;
  /**
   * Weight at the brush centre, from 0 to 1.
   */
  strength: number;
  falloff: FalloffCurve;
}

export class BrushShape {
  readonly radius: number;

  #strength: number;
  #falloff: Falloff;

  constructor(
    options: BrushShapeOptions
  ) {
    this.radius = options.radius;
    this.#strength = options.strength;
    this.#falloff = new Falloff(options.falloff);
  }

  weight(
    distance: number
  ): number {
    return this.#strength * this.#falloff.weight(distance / this.radius);
  }
}
