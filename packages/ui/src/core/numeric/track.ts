// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { NumericRange } from "./NumericRange.ts";

export interface TrackSpan {
  left: number;
  width: number;
}

export class Track {
  readonly left: number;
  readonly width: number;
  readonly range: NumericRange;

  constructor(
    span: TrackSpan,
    range: NumericRange
  ) {
    this.left = span.left;
    this.width = Math.max(span.width, 0);
    this.range = range;
  }

  get pixelsPerStep(): number | undefined {
    const { step, min, max } = this.range;
    const steps = (max - min) / step;
    if (
      this.width === 0 ||
      !Number.isFinite(steps) ||
      steps <= 0
    ) {
      return undefined;
    }

    return this.width / steps;
  }

  valueAt(
    clientX: number
  ): number | undefined {
    if (this.width === 0) {
      return undefined;
    }

    return this.range.at(
      clamp((clientX - this.left) / this.width, 0, 1)
    );
  }
}
