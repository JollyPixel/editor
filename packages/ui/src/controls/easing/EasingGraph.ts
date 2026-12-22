// Import Third-party Dependencies
import type { Easing } from "@jolly-pixel/math";

export interface EasingGraphFrame {
  width: number;
  height: number;
  inset: number;
}

export interface EasingGraphFitOptions {
  padding?: number;
  include?: Iterable<number>;
}

export interface EasingRange {
  min: number;
  max: number;
}

export interface GraphPoint {
  x: number;
  y: number;
}

export interface CurvePoint {
  t: number;
  value: number;
}

export interface GridLine {
  position: number;
  baseline: boolean;
}

// CONSTANTS
const kSamples = 128;
const kPadding = 0.25;
const kGridLines = 10;
const kEpsilon = 1e-9;

export class EasingGraph {
  static fit(
    easing: Easing,
    frame: EasingGraphFrame,
    options: EasingGraphFitOptions = {}
  ): EasingGraph {
    const { padding = kPadding, include = [] } = options;
    const values = [
      ...include,
      ...Array.from(samples(easing), (point) => point.value)
    ];
    const low = Math.min(0, ...values);
    const high = Math.max(1, ...values);

    return new EasingGraph(frame, {
      min: Math.floor((low - padding) * kGridLines) / kGridLines,
      max: Math.ceil((high + padding) * kGridLines) / kGridLines
    });
  }

  readonly frame: Readonly<EasingGraphFrame>;
  readonly range: Readonly<EasingRange>;

  constructor(
    frame: EasingGraphFrame,
    range: EasingRange
  ) {
    this.frame = Object.freeze({ ...frame });
    this.range = Object.freeze({ ...range });
  }

  toPoint(
    t: number,
    value: number
  ): GraphPoint {
    const { width, height, inset } = this.frame;
    const { min, max } = this.range;

    return {
      x: inset + (t * (width - (inset * 2))),
      y: inset + (((max - value) / (max - min)) * (height - (inset * 2)))
    };
  }

  toCurve(
    point: GraphPoint
  ): CurvePoint {
    const { width, height, inset } = this.frame;
    const { min, max } = this.range;
    const t = (point.x - inset) / (width - (inset * 2));
    const value = max - (((point.y - inset) / (height - (inset * 2))) * (max - min));

    return {
      t: Math.min(Math.max(t, 0), 1),
      value: Math.min(Math.max(value, min), max)
    };
  }

  * columns(): IterableIterator<GridLine> {
    for (let index = 0; index <= kGridLines; index++) {
      yield {
        position: this.toPoint(index / kGridLines, 0).x,
        baseline: index === 0 || index === kGridLines
      };
    }
  }

  * rows(): IterableIterator<GridLine> {
    const first = Math.ceil((this.range.min * kGridLines) - kEpsilon);
    const last = Math.floor((this.range.max * kGridLines) + kEpsilon);
    for (let index = first; index <= last; index++) {
      yield {
        position: this.toPoint(0, index / kGridLines).y,
        baseline: index === 0 || index === kGridLines
      };
    }
  }

  path(
    easing: Easing
  ): string {
    const json = easing.toJSON();
    const points = json.type === "steps" ?
      stairs(json.count, json.fromStart) :
      samples(easing);

    let path = "";
    for (const { t, value } of points) {
      const { x, y } = this.toPoint(t, value);
      path += `${path === "" ? "M" : " L"}${round(x)},${round(y)}`;
    }

    return path;
  }
}

function* samples(
  easing: Easing
): IterableIterator<CurvePoint> {
  for (let index = 0; index <= kSamples; index++) {
    const t = index / kSamples;

    yield {
      t,
      value: easing.evaluate(t)
    };
  }
}

function* stairs(
  count: number,
  fromStart: boolean
): IterableIterator<CurvePoint> {
  if (fromStart) {
    yield {
      t: 0,
      value: 0
    };
  }
  for (let step = 0; step < count; step++) {
    const value = (fromStart ? step + 1 : step) / count;
    yield {
      t: step / count,
      value
    };
    yield {
      t: (step + 1) / count,
      value
    };
  }
  if (!fromStart) {
    yield {
      t: 1,
      value: 1
    };
  }
}

function round(
  value: number
): number {
  return Math.round(value * 100) / 100;
}
