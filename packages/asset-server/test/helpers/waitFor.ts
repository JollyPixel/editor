// Import Node.js Dependencies
import { setTimeout } from "node:timers/promises";

export async function waitFor(
  predicate: () => boolean,
  timeoutMs = 5_000
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error("timed out waiting for a condition");
    }

    await setTimeout(5);
  }
}
