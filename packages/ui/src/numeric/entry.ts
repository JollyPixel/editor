// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/utils";

// Import Internal Dependencies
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

export interface NumericBounds {
  step: number;
  min: number;
  max: number;
}

export type StepDirection = 1 | -1;

export function formatNumber(
  value: number,
  step: number
): string {
  if (!Number.isFinite(value)) {
    return "";
  }

  return value.toFixed(measurePrecision(step, value));
}

export function quantize(
  value: number,
  step: number,
  min: number,
  max: number
): number {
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

export function parseNumericEntry(
  text: string,
  bounds: NumericBounds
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
    value: quantize(
      result.value,
      bounds.step,
      bounds.min,
      bounds.max
    )
  };
}

export function stepNumericEntry(
  start: number,
  direction: StepDirection,
  modifiers: ModifierKeys,
  bounds: NumericBounds
): number {
  return valueFromDelta({
    start,
    deltaPx: direction,
    step: bounds.step * modifierMultiplier(modifiers),
    pixelsPerStep: 1,
    min: bounds.min,
    max: bounds.max
  });
}
