// Import Node.js Dependencies
import assert from "node:assert/strict";

export function assertClose(
  actual: ArrayLike<number>,
  expected: ArrayLike<number>,
  tolerance = 1e-9
): void {
  assert.strictEqual(actual.length, expected.length);
  for (let index = 0; index < actual.length; index++) {
    const scale = Math.max(1, Math.abs(expected[index]));
    assert.ok(
      Math.abs(actual[index] - expected[index]) <= tolerance * scale,
      `expected [${Array.from(actual)}] to match [${Array.from(expected)}]`
    );
  }
}
