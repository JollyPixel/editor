// Import Third-party Dependencies
import {
  EASING_BOUNDS,
  type CubicBezierEasingJSON
} from "@jolly-pixel/math";

// Import Internal Dependencies
import { NumericRange } from "../../core/numeric/NumericRange.ts";
import type { CurvePoint } from "./EasingGraph.ts";

export type BezierHandle = 1 | 2;

export class BezierControl {
  static readonly TIME = new NumericRange({
    ...EASING_BOUNDS.x,
    step: 0.01
  });
  static readonly VALUE = new NumericRange({
    min: -1,
    max: 2,
    step: 0.01
  });

  readonly json: CubicBezierEasingJSON;
  readonly handle: BezierHandle;

  constructor(
    json: CubicBezierEasingJSON,
    handle: BezierHandle
  ) {
    this.json = json;
    this.handle = handle;
  }

  get point(): CurvePoint {
    const { x1, y1, x2, y2 } = this.json;

    return this.handle === 1 ?
      {
        t: x1,
        value: y1
      } :
      {
        t: x2,
        value: y2
      };
  }

  moveTo(
    point: CurvePoint
  ): BezierControl {
    const x = BezierControl.TIME.quantize(point.t);
    const y = BezierControl.VALUE.quantize(point.value);

    return new BezierControl(
      this.handle === 1 ?
        {
          ...this.json,
          x1: x,
          y1: y
        } :
        {
          ...this.json,
          x2: x,
          y2: y
        },
      this.handle
    );
  }
}
