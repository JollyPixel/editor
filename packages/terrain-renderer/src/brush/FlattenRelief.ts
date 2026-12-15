// Import Internal Dependencies
import type {
  GroundSample,
  Relief
} from "./Relief.ts";

export class FlattenRelief implements Relief {
  #target: number;

  constructor(
    target: number
  ) {
    this.#target = target;
  }

  delta(
    { height }: Pick<GroundSample, "height">
  ): number {
    return this.#target - height;
  }
}
