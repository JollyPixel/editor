// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  Easing,
  EASING_DIRECTIONS,
  EASING_TYPES,
  type EasingJSON,
  type Mat4,
  type Quat,
  type Vec3
} from "#src/index.ts";

// CONSTANTS
const kSixteenth = fc.integer({ min: -160, max: 160 }).map((value) => value / 16);
const kEntry = fc.integer({ min: -4, max: 4 });
const kColumn = fc.tuple(kEntry, kEntry, kEntry, kEntry);
const kParameter = fc.oneof(
  fc.double({ min: -5, max: 20, noNaN: true }),
  fc.constantFrom(-0, 1e308, -1e308)
);

export const PROGRESS = fc.double({ min: 0, max: 1, noNaN: true });

export const VECTOR: fc.Arbitrary<Vec3> = fc.tuple(kSixteenth, kSixteenth, kSixteenth);

export const SCALE: fc.Arbitrary<Vec3> = VECTOR.filter(
  (scale) => scale.every((value) => value !== 0)
);

export const ROTATION: fc.Arbitrary<Quat> = fc
  .tuple(kSixteenth, kSixteenth, kSixteenth, kSixteenth)
  .filter((parts) => parts.some((value) => value !== 0))
  .map(([x, y, z, w]) => {
    const length = Math.hypot(x, y, z, w);

    return [x / length, y / length, z / length, w / length];
  });

export const MATRIX: fc.Arbitrary<Mat4> = fc
  .tuple(kColumn, kColumn, kColumn, kColumn)
  .map(([x, y, z, w]) => [...x, ...y, ...z, ...w]);

export const EASING: fc.Arbitrary<Easing> = fc
  .record({
    type: fc.constantFrom(...EASING_TYPES),
    direction: fc.constantFrom(...EASING_DIRECTIONS),
    power: kParameter,
    overshoot: kParameter,
    amplitude: kParameter,
    period: kParameter,
    x1: kParameter,
    y1: kParameter,
    x2: kParameter,
    y2: kParameter,
    count: kParameter,
    fromStart: fc.boolean()
  })
  .map((json) => Easing.from(json as EasingJSON));
