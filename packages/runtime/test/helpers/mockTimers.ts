// Import Node.js Dependencies
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

// CONSTANTS
const kRounds = 10;

export async function advanceTimers(
  t: TestContext,
  milliseconds: number
): Promise<void> {
  await setImmediate();
  t.mock.timers.tick(milliseconds);
  for (let round = 1; round < kRounds; round++) {
    await setImmediate();
  }
}

export async function runAllTimers(
  t: TestContext
): Promise<void> {
  for (let round = 0; round < kRounds; round++) {
    await setImmediate();
    t.mock.timers.runAll();
  }
}
