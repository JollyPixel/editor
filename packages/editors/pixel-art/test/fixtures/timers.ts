// Import Node.js Dependencies
import type { TestContext } from "node:test";

export function mockWindowTimers(
  t: TestContext
): (ms?: number) => void {
  const timers = new Map<number, { due: number; callback: () => void; }>();
  let nextId = 0;
  let now = 0;

  t.mock.method(window, "setTimeout", (callback: () => void, delay = 0) => {
    timers.set(++nextId, { due: now + delay, callback });

    return nextId;
  });
  t.mock.method(window, "clearTimeout", (id: number) => {
    timers.delete(id);
  });

  return function elapse(ms = 10_000): void {
    now += ms;
    for (const [id, { due, callback }] of [...timers]) {
      if (due <= now) {
        timers.delete(id);
        callback();
      }
    }
  };
}
