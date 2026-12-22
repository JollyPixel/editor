// Import Internal Dependencies
import type { Quat } from "#src/index.ts";
import { assertClose } from "./assertClose.ts";

export function angleBetween(
  a: Readonly<Quat>,
  b: Readonly<Quat>
): number {
  const difference = Math.hypot(...a.map((value, index) => value - b[index]));
  const sum = Math.hypot(...a.map((value, index) => value + b[index]));

  return 4 * Math.atan2(
    Math.min(difference, sum),
    Math.max(difference, sum)
  );
}

export function assertSameRotation(
  actual: Readonly<Quat>,
  expected: Readonly<Quat>,
  tolerance?: number
): void {
  const dot = actual.reduce((sum, value, index) => sum + (value * expected[index]), 0);

  assertClose(
    dot < 0 ? actual.map((value) => -value) : actual,
    expected,
    tolerance
  );
}
