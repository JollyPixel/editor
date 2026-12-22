// Import Third-party Dependencies
import {
  EASING_BOUNDS,
  EASING_DIRECTIONS,
  EASING_TYPES,
  type CubicBezierEasingJSON,
  type EasingDirection,
  type EasingJSON,
  type EasingNumberParameterName,
  type EasingType
} from "@jolly-pixel/math";

// Import Internal Dependencies
import type { JollyOption } from "../../field/types.ts";
import { quantize } from "../../core/numeric/entry.ts";
import type { CurvePoint } from "./EasingGraph.ts";

export interface NumberParameter {
  kind: "number";
  key: EasingNumberParameterName;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

export interface BooleanParameter {
  kind: "boolean";
  key: "fromStart";
  label: string;
  value: boolean;
}

export type EasingParameter = NumberParameter | BooleanParameter;

export type BezierHandle = 1 | 2;

interface ParameterRange {
  min: number;
  max: number;
  step: number;
}

// CONSTANTS
const kStep = 0.01;
const kBezierY = {
  min: -1,
  max: 2
};
const kRanges: Readonly<Record<EasingNumberParameterName, ParameterRange>> = {
  power: {
    ...EASING_BOUNDS.power,
    step: kStep
  },
  overshoot: {
    ...EASING_BOUNDS.overshoot,
    step: kStep
  },
  amplitude: {
    ...EASING_BOUNDS.amplitude,
    step: kStep
  },
  period: {
    ...EASING_BOUNDS.period,
    step: kStep
  },
  x1: {
    ...EASING_BOUNDS.x,
    step: kStep
  },
  y1: {
    ...kBezierY,
    step: kStep
  },
  x2: {
    ...EASING_BOUNDS.x,
    step: kStep
  },
  y2: {
    ...kBezierY,
    step: kStep
  },
  count: {
    ...EASING_BOUNDS.count,
    step: 1
  }
};
const kTypeLabels: Readonly<Record<EasingType, string>> = {
  linear: "Linear",
  power: "Power",
  sine: "Sine",
  quad: "Quad",
  cubic: "Cubic",
  quart: "Quart",
  quint: "Quint",
  expo: "Expo",
  circ: "Circ",
  back: "Back",
  elastic: "Elastic",
  bounce: "Bounce",
  cubicBezier: "Cubic bezier",
  steps: "Steps"
};
const kDirectionLabels: Readonly<Record<EasingDirection, string>> = {
  in: "In",
  out: "Out",
  inOut: "In-out",
  outIn: "Out-in"
};

export const EASING_TYPE_OPTIONS: readonly JollyOption<EasingType>[] = EASING_TYPES.map((type) => {
  return {
    value: type,
    label: kTypeLabels[type]
  };
});

export const EASING_DIRECTION_OPTIONS: readonly JollyOption<EasingDirection>[] = EASING_DIRECTIONS.map(
  (direction) => {
    return {
      value: direction,
      label: kDirectionLabels[direction]
    };
  }
);

export function bezierHandle(
  json: CubicBezierEasingJSON,
  handle: BezierHandle
): CurvePoint {
  return handle === 1 ?
    {
      t: json.x1,
      value: json.y1
    } :
    {
      t: json.x2,
      value: json.y2
    };
}

export function moveBezierHandle(
  json: CubicBezierEasingJSON,
  handle: BezierHandle,
  t: number,
  value: number
): CubicBezierEasingJSON {
  const x = quantize(t, kStep, EASING_BOUNDS.x.min, EASING_BOUNDS.x.max);
  const y = quantize(value, kStep, kBezierY.min, kBezierY.max);

  return handle === 1 ?
    {
      ...json,
      x1: x,
      y1: y
    } :
    {
      ...json,
      x2: x,
      y2: y
    };
}

export function easingParameters(
  json: EasingJSON
): EasingParameter[] {
  switch (json.type) {
    case "linear":
    case "sine":
    case "quad":
    case "cubic":
    case "quart":
    case "quint":
    case "expo":
    case "circ":
    case "bounce":
      return [];
    case "power":
      return [
        numberParameter("power", json.power)
      ];
    case "back":
      return [
        numberParameter("overshoot", json.overshoot)
      ];
    case "elastic":
      return [
        numberParameter("amplitude", json.amplitude),
        numberParameter("period", json.period)
      ];
    case "cubicBezier":
      return [
        numberParameter("x1", json.x1),
        numberParameter("y1", json.y1),
        numberParameter("x2", json.x2),
        numberParameter("y2", json.y2)
      ];
    case "steps":
      return [
        numberParameter("count", json.count),
        {
          kind: "boolean",
          key: "fromStart",
          label: "from start",
          value: json.fromStart
        }
      ];
    default:
      return json satisfies never;
  }
}

export function describeEasing(
  json: EasingJSON
): string {
  const name = kTypeLabels[json.type];
  switch (json.type) {
    case "linear":
      return name;
    case "cubicBezier":
      return `${name} ${json.x1}, ${json.y1}, ${json.x2}, ${json.y2}`;
    case "steps":
      return `${name} ${json.count}${json.fromStart ? " from start" : ""}`;
    case "power":
      return `${kDirectionLabels[json.direction]} power ${json.power}`;
    default:
      return `${kDirectionLabels[json.direction]} ${name.toLowerCase()}`;
  }
}

function numberParameter(
  key: EasingNumberParameterName,
  value: number
): NumberParameter {
  return {
    kind: "number",
    key,
    label: key,
    ...kRanges[key],
    value
  };
}
