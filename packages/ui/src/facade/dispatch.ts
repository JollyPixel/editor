// Import Third-party Dependencies
import { Easing } from "@jolly-pixel/math";

// Import Internal Dependencies
import type {
  ButtonGroupDefaults
} from "../controls/choice/ButtonGroup.ts";
import type {
  Interval,
  JollyOption
} from "../field/types.ts";
import type { LayerGridMode } from "../controls/choice/LayerGrid.ts";
import {
  isVec2Like,
  isVec3Like,
  isVec4Like,
  parseVec2Pair
} from "../controls/math/guards.ts";
import type {
  AxisStyle,
  Vector2Pair
} from "../controls/math/types.ts";

// CONSTANTS
const kHexColor = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const kMathTags: readonly DispatchTag[] = [
  "jolly-point2d",
  "jolly-quaternion",
  "jolly-vector2",
  "jolly-vector3",
  "jolly-vector4"
];

export type ButtonGroupLayout = ButtonGroupDefaults["layout"];

export type DispatchTag =
  | "jolly-button-group"
  | "jolly-checkbox"
  | "jolly-color"
  | "jolly-easing"
  | "jolly-flags"
  | "jolly-layer-grid"
  | "jolly-number"
  | "jolly-point2d"
  | "jolly-quaternion"
  | "jolly-range"
  | "jolly-select"
  | "jolly-slider"
  | "jolly-spin-slider"
  | "jolly-text"
  | "jolly-toggle"
  | "jolly-vector2"
  | "jolly-vector3"
  | "jolly-vector4";

export type DispatchView =
  | "buttons"
  | "flags"
  | "layers"
  | "point2d"
  | "quaternion"
  | "spin"
  | "toggle";

export interface DispatchOptions<TValue> {
  min?: number;
  max?: number;
  step?: number;
  options?: Record<string, TValue>;
  view?: DispatchView;
  /**
   * Adds an alpha channel to a color field and switches its output to
   * `#rrggbbaa`. Defaults to on when the bound value is already eight digits.
   */
  alpha?: boolean;
  axisLabels?: Record<string, string>;
  axes?: Vector2Pair;
  axisStyle?: AxisStyle;
  layout?: ButtonGroupLayout;
  columns?: number;
  count?: number;
  mode?: LayerGridMode;
  start?: number;
  names?: Record<number, string>;
}

export function dispatchTag<TValue>(
  value: TValue,
  options: DispatchOptions<TValue> = {}
): DispatchTag {
  if (options.options !== undefined) {
    if (options.view === "buttons") {
      return "jolly-button-group";
    }
    if (options.view === "flags" && typeof value === "number") {
      return "jolly-flags";
    }

    return "jolly-select";
  }
  if (typeof value === "boolean") {
    return options.view === "toggle"
      ? "jolly-toggle"
      : "jolly-checkbox";
  }
  if (typeof value === "number") {
    if (options.view === "layers") {
      return "jolly-layer-grid";
    }
    if (options.min === undefined || options.max === undefined) {
      return "jolly-number";
    }

    return options.view === "spin"
      ? "jolly-spin-slider"
      : "jolly-slider";
  }
  if (typeof value === "string") {
    return kHexColor.test(value) ? "jolly-color" : "jolly-text";
  }
  if (Easing.parse(value) !== null) {
    return "jolly-easing";
  }
  if (isInterval(value)) {
    return "jolly-range";
  }
  if (isVec4Like(value)) {
    return options.view === "quaternion"
      ? "jolly-quaternion"
      : "jolly-vector4";
  }
  if (isVec3Like(value)) {
    return "jolly-vector3";
  }
  if (isVec2Like(value)) {
    return options.view === "point2d"
      ? "jolly-point2d"
      : "jolly-vector2";
  }
  if (parseVec2Pair(value) !== null) {
    return "jolly-vector2";
  }

  throw new TypeError(
    `@jolly-pixel/ui facade: no control dispatches for this value (${typeof value})`
  );
}

export function isMathTag(
  tag: DispatchTag
): boolean {
  return kMathTags.includes(tag);
}

export function toJollyOptions<TValue>(
  record: Record<string, TValue>
): JollyOption<TValue>[] {
  return Object.entries(record).map(([label, optionValue]) => {
    return {
      value: optionValue,
      label
    };
  });
}

export function numericOptions<TValue>(
  record: Record<string, TValue>
): JollyOption<number>[] {
  const options: JollyOption<number>[] = [];
  for (const [label, value] of Object.entries(record)) {
    if (typeof value === "number") {
      options.push({
        value,
        label
      });
    }
  }

  return options;
}

function isInterval(
  value: unknown
): value is Interval {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  if (!("from" in value) || !("to" in value)) {
    return false;
  }

  return typeof value.from === "number" && typeof value.to === "number";
}
