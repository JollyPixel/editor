// Import Internal Dependencies
import type { Relief } from "./Relief.ts";

export class RaiseRelief implements Relief {
  #lift: number;

  constructor(
    lift: number
  ) {
    this.#lift = lift;
  }

  delta(): number {
    return this.#lift;
  }
}
