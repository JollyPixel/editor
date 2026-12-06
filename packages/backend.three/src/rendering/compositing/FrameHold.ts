// Import Internal Dependencies
import type { SceneLayout } from "./SceneLayout.ts";

// CONSTANTS
const kHoldLimitMs = 1000;

export interface FrameHoldOptions {
  limitMs?: number;
  now?: () => number;
}

export class FrameHold {
  #limitMs: number;
  #now: () => number;
  #presented: SceneLayout | null = null;
  #heldSince: number | null = null;

  constructor(
    options: FrameHoldOptions = {}
  ) {
    this.#limitMs = options.limitMs ?? kHoldLimitMs;
    this.#now = options.now ?? (() => performance.now());
  }

  presents(
    layout: SceneLayout,
    pendingCompiles: number
  ): boolean {
    if (this.#holds(layout, pendingCompiles)) {
      this.#heldSince ??= this.#now();

      return false;
    }

    this.#presented = layout;
    this.#heldSince = null;

    return true;
  }

  release(): void {
    this.#presented = null;
    this.#heldSince = null;
  }

  #holds(
    layout: SceneLayout,
    pendingCompiles: number
  ): boolean {
    if (
      pendingCompiles === 0 ||
      this.#presented === null ||
      layout.equals(this.#presented)
    ) {
      return false;
    }

    return this.#heldSince === null ||
      this.#now() - this.#heldSince < this.#limitMs;
  }
}
