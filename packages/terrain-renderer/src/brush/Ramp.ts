// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/math";

// Import Internal Dependencies
import type { SamplePoint } from "../terrain/grid/ChunkCoord.ts";
import type { BrushShape } from "./BrushShape.ts";
import { GroundRect } from "./GroundRect.ts";
import type {
  GroundSample,
  Relief
} from "./Relief.ts";
import type { BrushFootprint } from "./TerrainStamp.ts";

export interface RampEnd extends SamplePoint {
  readonly height: number;
}

export class Ramp implements BrushFootprint, Relief {
  readonly area: GroundRect;

  #from: RampEnd;
  #to: RampEnd;
  #shape: BrushShape;

  constructor(
    from: RampEnd,
    to: RampEnd,
    shape: BrushShape
  ) {
    this.area = GroundRect.around([from, to], shape.radius);
    this.#from = from;
    this.#to = to;
    this.#shape = shape;
  }

  weightAt(
    x: number,
    z: number
  ): number {
    const along = this.#along(x, z);

    return this.#shape.weight(Math.hypot(
      x - this.#from.x - (this.#to.x - this.#from.x) * along,
      z - this.#from.z - (this.#to.z - this.#from.z) * along
    ));
  }

  delta(
    { x, z, height }: Pick<GroundSample, "x" | "z" | "height">
  ): number {
    return this.#from.height + (this.#to.height - this.#from.height) * this.#along(x, z) - height;
  }

  #along(
    x: number,
    z: number
  ): number {
    const dx = this.#to.x - this.#from.x;
    const dz = this.#to.z - this.#from.z;
    const lengthSquared = dx * dx + dz * dz;

    return lengthSquared === 0 ?
      0 :
      clamp(((x - this.#from.x) * dx + (z - this.#from.z) * dz) / lengthSquared, 0, 1);
  }
}
