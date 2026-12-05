// Import Internal Dependencies
import type {
  EasingCurveType,
  EasingDirection
} from "./types.ts";

// CONSTANTS
const kTau = Math.PI * 2;
const kBounceScale = 7.5625;
const kBounceSpan = 2.75;

export type EaseFunction = (t: number) => number;

export const CURVES: Readonly<Record<EasingCurveType, EaseFunction>> = {
  sine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  quad: (t) => t ** 2,
  cubic: (t) => t ** 3,
  quart: (t) => t ** 4,
  quint: (t) => t ** 5,
  expo: (t) => (t === 0 ? 0 : 2 ** ((10 * t) - 10)),
  circ: (t) => 1 - Math.sqrt(1 - (t * t)),
  bounce: (t) => 1 - bounceOut(1 - t)
};

export function powerIn(
  power: number
): EaseFunction {
  return (t) => t ** power;
}

export function backIn(
  overshoot: number
): EaseFunction {
  return (t) => t * t * (((overshoot + 1) * t) - overshoot);
}

export function elasticIn(
  amplitude: number,
  period: number
): EaseFunction {
  const shift = (period / kTau) * Math.asin(1 / amplitude);

  return (t) => {
    if (t === 0 || t === 1) {
      return t;
    }

    return -(amplitude * (2 ** (10 * (t - 1))) * Math.sin(((t - 1 - shift) * kTau) / period));
  };
}

export function stepsEase(
  count: number,
  fromStart: boolean
): EaseFunction {
  const round = fromStart ? Math.ceil : Math.floor;

  return (t) => round(t * count) / count;
}

export function orient(
  easeIn: EaseFunction,
  direction: EasingDirection
): EaseFunction {
  switch (direction) {
    case "in":
      return easeIn;
    case "out":
      return (t) => 1 - easeIn(1 - t);
    case "inOut":
      return (t) => (
        t < 0.5 ?
          easeIn(t * 2) / 2 :
          1 - (easeIn(2 - (t * 2)) / 2)
      );
    case "outIn":
      return (t) => (
        t < 0.5 ?
          (1 - easeIn(1 - (t * 2))) / 2 :
          (easeIn((t * 2) - 1) + 1) / 2
      );
    default:
      return direction satisfies never;
  }
}

function bounceOut(
  t: number
): number {
  if (t < 1 / kBounceSpan) {
    return kBounceScale * t * t;
  }
  if (t < 2 / kBounceSpan) {
    const shifted = t - (1.5 / kBounceSpan);

    return (kBounceScale * shifted * shifted) + 0.75;
  }
  if (t < 2.5 / kBounceSpan) {
    const shifted = t - (2.25 / kBounceSpan);

    return (kBounceScale * shifted * shifted) + 0.9375;
  }

  const shifted = t - (2.625 / kBounceSpan);

  return (kBounceScale * shifted * shifted) + 0.984375;
}
