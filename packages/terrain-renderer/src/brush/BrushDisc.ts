// Import Internal Dependencies
import type { SamplePoint } from "../terrain/grid/ChunkCoord.ts";
import type { BrushShape } from "./BrushShape.ts";
import { GroundRect } from "./GroundRect.ts";
import type { BrushFootprint } from "./TerrainStamp.ts";

export class BrushDisc implements BrushFootprint {
  readonly area: GroundRect;

  #centre: SamplePoint;
  #shape: BrushShape;

  constructor(
    centre: SamplePoint,
    shape: BrushShape
  ) {
    this.area = GroundRect.around([centre], shape.radius);
    this.#centre = centre;
    this.#shape = shape;
  }

  weightAt(
    x: number,
    z: number
  ): number {
    return this.#shape.weight(Math.hypot(x - this.#centre.x, z - this.#centre.z));
  }
}
