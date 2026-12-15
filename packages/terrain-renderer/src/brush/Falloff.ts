// CONSTANTS
export const FALLOFF_CURVES = Object.freeze([
  "smooth",
  "linear",
  "sphere",
  "sharp",
  "constant"
] as const);
const kWeights: Readonly<Record<FalloffCurve, (distance: number) => number>> = {
  smooth: (distance) => 1 - distance * distance * (3 - 2 * distance),
  linear: (distance) => 1 - distance,
  sphere: (distance) => Math.sqrt(1 - distance * distance),
  sharp: (distance) => (1 - distance) * (1 - distance),
  constant: () => 1
};

export type FalloffCurve = typeof FALLOFF_CURVES[number];

export class Falloff {
  readonly curve: FalloffCurve;

  constructor(
    curve: FalloffCurve
  ) {
    this.curve = curve;
  }

  get halfDistance(): number | null {
    if (this.curve === "constant") {
      return null;
    }

    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step++) {
      const middle = (low + high) / 2;
      if (this.weight(middle) > 0.5) {
        low = middle;
      }
      else {
        high = middle;
      }
    }

    return (low + high) / 2;
  }

  weight(
    distance: number
  ): number {
    return distance > 1 ? 0 : kWeights[this.curve](Math.max(distance, 0));
  }
}
