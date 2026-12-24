// Import Node.js Dependencies
import assert from "node:assert/strict";

export function assertClose(
  actual: object,
  expected: object
): void {
  for (const [key, value] of Object.entries(expected)) {
    const difference = Math.abs(Reflect.get(actual, key) - value);
    assert.ok(
      difference < 1e-6,
      `expected ${JSON.stringify(actual)} to match ${JSON.stringify(expected)}`
    );
  }
}
