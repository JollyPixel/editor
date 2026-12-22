// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { unitRatio } from "./bounds.ts";
import {
  evaluate,
  type EvalResult
} from "./evaluate.ts";
import {
  modifierMultiplier,
  type ModifierKeys
} from "./modifierMultiplier.ts";
import {
  decimalPlaces,
  measurePrecision,
  roundToPrecision
} from "./precision.ts";
import { valueFromDelta } from "./valueFromDelta.ts";

export interface NumericRangeOptions {
  step: number;
  /**
   * @default -Infinity
   */
  min?: number;
  /**
   * @default Infinity
   */
  max?: number;
}

export type StepDirection = 1 | -1;

export class NumericRange {
  readonly step: number;
  readonly min: number;
  readonly max: number;

  constructor(
    options: NumericRangeOptions
  ) {
    this.step = options.step;
    this.min = options.min ?? Number.NEGATIVE_INFINITY;
    this.max = options.max ?? Number.POSITIVE_INFINITY;
  }

  ratio(
    value: number,
    degenerate = 0
  ): number {
    return unitRatio(value, this.min, this.max, degenerate);
  }

  at(
    ratio: number
  ): number {
    return this.quantize(
      this.min + (ratio * (this.max - this.min))
    );
  }

  quantize(
    value: number
  ): number {
    const { step, min, max } = this;
    const stepped = step > 0
      ? Math.round(value / step) * step
      : value;
    const onGrid = clamp(
      roundToPrecision(stepped, decimalPlaces(step)),
      min,
      max
    );
    const bound = value - min <= max - value ? min : max;

    return Math.abs(onGrid - value) <= Math.abs(bound - value) ? onGrid : bound;
  }

  nudge(
    value: number,
    direction: StepDirection,
    modifiers: ModifierKeys
  ): number {
    return valueFromDelta({
      start: value,
      deltaPx: direction,
      step: this.step * modifierMultiplier(modifiers),
      pixelsPerStep: 1,
      min: this.min,
      max: this.max
    });
  }

  parse(
    text: string
  ): EvalResult | null {
    const trimmed = text.trim();
    if (trimmed === "") {
      return null;
    }

    const result = evaluate(trimmed);
    if (!result.ok) {
      return result;
    }

    return {
      ok: true,
      value: this.quantize(result.value)
    };
  }

  format(
    value: number
  ): string {
    if (!Number.isFinite(value)) {
      return "";
    }

    return value.toFixed(measurePrecision(this.step, value));
  }
}
